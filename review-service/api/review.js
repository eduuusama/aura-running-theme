// Takes a review from /pages/review on the storefront.
//
// The body is JSON: the signed token from the email link, the stars, the
// words, and optionally one photograph as base64. The page shrinks the
// photograph to 2000px before sending, which keeps a phone picture well
// under Vercel's 4.5MB request limit.

import { config } from "../lib/config.js";
import { cors } from "../lib/cors.js";
import { verify } from "../lib/token.js";
import { uploadPhoto, saveReview } from "../lib/store.js";
import { send } from "../lib/email.js";
import { thankReviewer } from "../lib/sequence.js";
import { gql } from "../lib/shopify.js";

const MAX_PHOTO = 4 * 1024 * 1024;
const MAX_PHOTOS = 4;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

const clean = (s, max) => String(s || "").replace(/\s+\n/g, "\n").trim().slice(0, max);

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  const input = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  // Two ways in: the signed link from a review email, or the popup on a
  // product page, which sends a name, an email and the product handle. The
  // popup's email must be on a real order of that product, so a review
  // written there is still a buyer's.
  let claim;
  if (input.t) {
    claim = verify(input.t, config.secret());
    if (!claim || !claim.p || !claim.o) return res.status(400).json({ error: "This review link is not valid." });
  } else {
    const name = clean(input.name, 60);
    const email = String(input.email || "").trim().toLowerCase();
    if (!name) return res.status(400).json({ error: "Add your name." });
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: "Add the email you ordered with." });
    try {
      claim = await findBuyer(email, String(input.product || ""), name);
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Something went wrong. Please try again in a minute." });
    }
    if (!claim) return res.status(404).json({ error: "We could not find an order of this product with that email. Use the email you ordered with." });
  }

  const rating = Number(input.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ error: "Choose from one to five stars." });
  const title = clean(input.title, 120);
  const body = clean(input.body, 4000);
  if (!input.t && title.length < 2) return res.status(400).json({ error: "Add a headline." });
  if (body.length < 2) return res.status(400).json({ error: "Write a line or two about it." });

  try {
    // Up to MAX_PHOTOS pictures. The page sends photos[]; an older page sent
    // a single photo, which still works.
    const list = (Array.isArray(input.photos) ? input.photos : input.photo?.data ? [input.photo] : []).filter((p) => p?.data);
    if (list.length > MAX_PHOTOS) return res.status(400).json({ error: `Up to ${MAX_PHOTOS} photos.` });
    const bufs = [];
    for (const p of list) {
      if (!TYPES.includes(p.type)) return res.status(400).json({ error: "Photos need to be JPEG, PNG or WebP." });
      const buf = Buffer.from(p.data, "base64");
      if (buf.length > MAX_PHOTO) return res.status(400).json({ error: "One of those photos is too large." });
      bufs.push([buf, p.type]);
    }
    const photoIds = [];
    for (const [buf, type] of bufs) {
      photoIds.push(await uploadPhoto(buf, type, `Customer photo of ${claim.h} by ${claim.a || "a verified buyer"}`));
    }
    const saved = await saveReview({ claim, rating, title, body, photoIds });

    if (config.notify) {
      const store = config.shopDomain().replace(".myshopify.com", "");
      const legacy = saved.id.split("/").pop();
      await send({
        to: config.notify,
        subject: `New review: ${rating}/5 for ${saved.productTitle}`,
        text: [
          `${claim.a} (${claim.n}) gave ${saved.productTitle} ${rating} of 5${photoIds.length ? `, with ${photoIds.length} photo${photoIds.length > 1 ? "s" : ""}` : ""}.`,
          "",
          title ? `${title}\n` : "",
          body,
          "",
          config.autoPublish
            ? "It is live on the product page."
            : "It is a draft until you set it to Active. Publish every genuine review, low scores included.",
          `https://admin.shopify.com/store/${store}/content/metaobjects/entries/ee_review/${legacy}`,
        ].join("\n"),
      }).catch((e) => console.error("notify failed", e));
    }
    // The thank-you and its code. A failure here must not tell the customer
    // their review was lost, because it was not.
    await thankReviewer(claim.o).then((r) => console.log(JSON.stringify({ thanks: r }))).catch((e) => console.error("thanks failed", e));
    return res.status(200).json({ ok: true, published: config.autoPublish });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Something went wrong saving that. Please try again in a minute." });
  }
}

const BUYER = `
query Buyer($q: String!) {
  orders(first: 25, query: $q, sortKey: CREATED_AT, reverse: true) {
    nodes {
      legacyResourceId name email cancelledAt
      lineItems(first: 30) { nodes { product { legacyResourceId handle } } }
    }
  }
}`;

// The newest order on this email that carries the product, or null.
export async function findBuyer(email, handle, name) {
  if (!handle) return null;
  const data = await gql(BUYER, { q: `email:"${email.replace(/"/g, "")}"` });
  for (const o of data.orders.nodes) {
    if (o.cancelledAt || (o.email || "").toLowerCase() !== email) continue;
    const p = o.lineItems.nodes.map((l) => l.product).find((x) => x && x.handle === handle);
    if (p) return { o: o.legacyResourceId, n: o.name, p: p.legacyResourceId, h: p.handle, a: name };
  }
  return null;
}
