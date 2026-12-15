// The emails after the receipt, one order at a time.
//
//   social    two days after the order: where we post, nothing for sale
//   review1   two days after the carrier says delivered, or seven after it
//             shipped if no delivery scan ever comes back
//   review2   two days after review1, for whatever is still unreviewed
//   review3   two days after review2
//   review4   five days after review3, the last ask
//
// Each ask goes only while something on the order is unreviewed. Once every
// product has a review the remaining asks are recorded as skipped.
//
// The receipt, the shipping email and the delivered email are Shopify's own
// notifications and are not sent from here.
//
// What has gone out is written on the order, in the aura.emails metafield as
// { step: ISO time }, and as an email-<step> tag anyone can see in the admin.
// That record is what makes every path here safe to run twice: Shopify Flow
// calls a step at the exact moment, the daily cron catches whatever Flow did
// not, and neither can send a step the record already has.

import { config, STEPS, TAG_OPTOUT, REVIEW_TYPE } from "./config.js";
import { gql, check, gid } from "./shopify.js";
import { sign } from "./token.js";
import { render, send } from "./email.js";

const DAY = 86400000;
// Flow and the cron can land a few hours either side of a whole day.
const SLACK = 3 * 3600000;

export const ORDER_FIELDS = `
  id legacyResourceId name email createdAt cancelledAt tags
  displayFulfillmentStatus
  emails: metafield(namespace: "aura", key: "emails") { value }
  customer { legacyResourceId firstName lastName tags }
  fulfillments(first: 10) { createdAt deliveredAt }
  lineItems(first: 30) {
    nodes {
      currentQuantity
      product { legacyResourceId handle title status featuredMedia { preview { image { url } } } }
    }
  }`;

const ONE = `query O($id: ID!) { order(id: $id) { ${ORDER_FIELDS} } }`;

export async function fetchOrder(id) {
  const data = await gql(ONE, { id: String(id).startsWith("gid://") ? id : gid("Order", id) });
  return data.order;
}

export function logOf(order) {
  try {
    return JSON.parse(order.emails?.value || "{}");
  } catch {
    return {};
  }
}

export function deliveredAt(order) {
  return (order.fulfillments || []).map((f) => f.deliveredAt).filter(Boolean).sort().pop() || null;
}

export function shippedAt(order) {
  return (order.fulfillments || []).map((f) => f.createdAt).filter(Boolean).sort().pop() || null;
}

export function reviewableItems(order) {
  const seen = new Set();
  const out = [];
  for (const li of order.lineItems?.nodes || []) {
    const p = li.product;
    if (!p || li.currentQuantity <= 0 || p.status !== "ACTIVE") continue;
    if (config.skipHandles.includes(p.handle) || seen.has(p.legacyResourceId)) continue;
    seen.add(p.legacyResourceId);
    out.push(p);
  }
  return out;
}

// Which step, if any, is due now. One step per order per call, so a past
// order catching up gets one email a day rather than three in one morning.
export function dueStep(order, now = Date.now()) {
  if (order.cancelledAt || !order.email) return null;
  const log = logOf(order);
  const t = (iso) => new Date(iso).getTime();
  const created = t(order.createdAt);

  if (!log.social && now >= created + config.socialAfterOrder * DAY - SLACK && now <= created + config.socialMaxAge * DAY) {
    return "social";
  }
  if (!log.review1) {
    const d = deliveredAt(order);
    const s = shippedAt(order);
    if (d && now >= t(d) + config.reviewAfterDelivered * DAY - SLACK) return "review1";
    if (!d && s && now >= t(s) + config.reviewAfterShipped * DAY - SLACK) return "review1";
    return null;
  }
  for (const [prev, step, gap] of [["review1", "review2", config.reminderGap], ["review2", "review3", config.reminderGap], ["review3", "review4", config.lastGap]]) {
    if (log[step]) continue;
    return log[prev] && now >= t(log[prev]) + gap * DAY - SLACK ? step : null;
  }
  return null;
}

async function unreviewed(order, items) {
  if (!items.length) return items;
  const aliases = items
    .map((p, i) => `r${i}: metaobjectByHandle(handle: { type: "${REVIEW_TYPE}", handle: "o${order.legacyResourceId}-p${p.legacyResourceId}" }) { id }`)
    .join("\n");
  const data = await gql(`query { ${aliases} }`);
  return items.filter((_, i) => !data[`r${i}`]);
}

export function displayName(c) {
  if (!c?.firstName) return "Verified buyer";
  return c.lastName ? `${c.firstName} ${c.lastName[0]}.` : c.firstName;
}

const sized = (url, w) => (url ? `${url}${url.includes("?") ? "&" : "?"}width=${w}` : "");

// One photograph per ask, so four reminders never look like one email sent
// four times. Shopify Files, cropped by the CDN.
const F = "https://cdn.shopify.com/s/files/1/0800/3577/4722/files/";
const WIDE = "&width=1200&height=500&crop=center";
const PHOTO = {
  review1: `${F}trail-running-socks-hero.jpg?v=1774639704${WIDE}`,
  review2: `${F}100-mile-blister-prevention-hero.jpg?v=1774639709${WIDE}`,
  review3: `${F}dolomites-runner-rear-view.jpg?v=1789173948${WIDE}`,
  review4: `${F}marathon-runners-motion.png?v=1774639709${WIDE}`,
};

const COPY = {
  review1: {
    subject: (n) => (n > 1 ? "How did they hold up?" : "How did it hold up?"),
    headline: (first) => (first ? `Thank you, ${first}.` : "Thank you."),
    intro:
      "You have had a little time on the road with it now. If it earned a few words, we would like to read them, and so would the next runner deciding.",
    preheader: "Tap a star, add a photo if you have one.",
  },
  review2: {
    subject: () => "Got a photo of it on the run?",
    headline: () => "Got a photo of it?",
    intro:
      "A picture of it after a long run tells the next runner more than anything we could shoot. A star, a line and a photo takes about a minute.",
    preheader: "A star, a line and a photo takes about a minute.",
  },
  review3: {
    subject: () => "Help the next runner decide",
    headline: () => "Help the next runner decide.",
    intro:
      "Most runners find us through someone else's honest word. Yours, good or bad, goes on the product page exactly as written.",
    preheader: "Good or bad, it goes on the page as written.",
  },
  review4: {
    subject: () => "One last ask",
    headline: () => "One last ask.",
    intro:
      "If you have a minute this week, a few words on how it held up would mean a lot to us. This is the last time we will ask about this order.",
    preheader: "The last time we will ask about this order.",
  },
};

export function reviewToken(order, p) {
  const c = order.customer;
  return sign(
    { o: order.legacyResourceId, n: order.name, p: p.legacyResourceId, h: p.handle, c: c?.legacyResourceId || null, a: displayName(c) },
    config.secret(),
  );
}

// The same links an email carries, for the page's order lookup.
export function reviewLinks(order, items) {
  const base = `${config.storefront}/pages/review`;
  return items.map((p) => ({
    title: p.title,
    handle: p.handle,
    image: sized(p.featuredMedia?.preview?.image?.url, 560),
    url: `${base}?t=${reviewToken(order, p)}`,
  }));
}

export function buildReview(step, order, items, address) {
  const secret = config.secret();
  const base = `${config.storefront}/pages/review`;
  const c = order.customer;
  const copy = COPY[step];
  const linked = items.map((p) => {
    const t = reviewToken(order, p);
    const links = {};
    for (let r = 1; r <= 5; r++) links[`link_${r}`] = `${base}?t=${t}&r=${r}`;
    return { title: p.title, image: sized(p.featuredMedia?.preview?.image?.url, 560), ...links, plain: `${base}?t=${t}` };
  });
  const unsubscribe = unsubscribeLink(order);
  const subject = copy.subject(items.length);
  const headline = copy.headline(c?.firstName || "");
  const html = render(
    "review",
    {
      subject, headline, intro: copy.intro, preheader: copy.preheader, photo: PHOTO[step],
      order_name: order.name, review_link: linked[0].plain,
      unsubscribe_link: unsubscribe, "shop.address.summary": address || "",
    },
    linked.map(({ plain, ...row }) => row),
  );
  const text = [
    headline, "", copy.intro, "",
    ...linked.map((l) => `${l.title}: ${l.plain}`), "",
    "Every genuine review goes on the product page as written, whatever it scores.", "",
    `Unsubscribe: ${unsubscribe}`,
  ].join("\n");
  return { subject, html, text, unsubscribe };
}

export function buildSocial(order, address) {
  const unsubscribe = unsubscribeLink(order);
  const html = render("social", { order_name: order.name, unsubscribe_link: unsubscribe, "shop.address.summary": address || "" });
  const text = [
    "Come and run with us.", "",
    "Thank you again for your order. This is where we post the long runs, the race-day routines and what we are working on next.", "",
    "Instagram: https://www.instagram.com/aura__running/",
    "TikTok: https://www.tiktok.com/@aurarrunning", "",
    `Unsubscribe: ${unsubscribe}`,
  ].join("\n");
  return { subject: "Come and run with us", html, text, unsubscribe };
}

function unsubscribeLink(order) {
  const t = sign({ c: order.customer?.legacyResourceId || null, e: order.email }, config.secret());
  return `${config.apiBase()}/api/unsubscribe?t=${t}`;
}

let addressCache = null;
async function shopAddress() {
  if (addressCache !== null) return addressCache;
  const shop = await gql(`{ shop { billingAddress { formatted } } }`);
  addressCache = (shop.shop.billingAddress?.formatted || []).join(", ");
  return addressCache;
}

async function record(order, step, value) {
  if (config.dryRun) return;
  const log = { ...logOf(order), [step]: value };
  check(
    (await gql(
      `mutation S($m: [MetafieldsSetInput!]!) { metafieldsSet(metafields: $m) { userErrors { field message } } }`,
      { m: [{ ownerId: order.id, namespace: "aura", key: "emails", type: "json", value: JSON.stringify(log) }] },
    )).metafieldsSet,
    "metafieldsSet",
  );
  check(
    (await gql(
      `mutation T($id: ID!, $tags: [String!]!) { tagsAdd(id: $id, tags: $tags) { userErrors { field message } } }`,
      { id: order.id, tags: [`email-${step}`] },
    )).tagsAdd,
    "tagsAdd",
  );
  order.emails = { value: JSON.stringify(log) };
}

// The thank-you after a review: once per order, the first time any of its
// products is reviewed, with the discount code. Not tied to the score.
export function buildThanks(order, code, address) {
  const unsubscribe = unsubscribeLink(order);
  const first = order.customer?.firstName || "";
  const headline = first ? `Thank you, ${first}.` : "Thank you.";
  const html = render("thanks", {
    headline, code, order_name: order.name,
    unsubscribe_link: unsubscribe, "shop.address.summary": address || "",
  });
  const text = [
    headline, "",
    "Your review is in. It goes on the product page as written.", "",
    `15% off your next order: ${code}`,
    "Enter it at checkout. One use per customer, on anything in the shop.", "",
    `${config.storefront}/collections/all`, "",
    `Unsubscribe: ${unsubscribe}`,
  ].join("\n");
  return { subject: "Thank you for your review. Here is 15% off.", html, text, unsubscribe };
}

export async function thankReviewer(orderId) {
  const code = config.thanksCode;
  if (!code) return { result: "off" };
  const order = await fetchOrder(orderId);
  if (!order) return { result: "no such order" };
  if (logOf(order).thanks) return { order: order.name, result: "already thanked" };
  if (!order.email) return { order: order.name, result: "no email" };
  if ((order.customer?.tags || []).includes(TAG_OPTOUT)) return { order: order.name, result: "opted out" };
  const mail = buildThanks(order, code, await shopAddress());
  await send({
    to: order.email,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
    headers: { "List-Unsubscribe": `<${mail.unsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  });
  await record(order, "thanks", new Date().toISOString());
  return { order: order.name, result: "sent" };
}

// Sends one step for one order, or records why it did not. Returns what it
// did, for the log.
export async function sendStep(order, step) {
  if (!STEPS.includes(step)) return { order: order.name, step, result: "unknown step" };
  const log = logOf(order);
  if (log[step]) return { order: order.name, step, result: "already sent" };
  if (step === "review2" && !log.review1) return { order: order.name, step, result: "review1 not sent yet" };
  if (step === "review3" && !log.review2) return { order: order.name, step, result: "review2 not sent yet" };
  if (step === "review4" && !log.review3) return { order: order.name, step, result: "review3 not sent yet" };
  if (order.cancelledAt) return { order: order.name, step, result: "cancelled" };
  if (!order.email) return { order: order.name, step, result: "no email" };

  if ((order.customer?.tags || []).includes(TAG_OPTOUT)) {
    await record(order, step, "skipped: opted out");
    return { order: order.name, step, result: "opted out" };
  }

  let mail;
  if (step === "social") {
    mail = buildSocial(order, await shopAddress());
  } else {
    if (!(order.fulfillments || []).length) return { order: order.name, step, result: "not fulfilled yet" };
    const items = await unreviewed(order, reviewableItems(order));
    if (!items.length) {
      await record(order, step, "skipped: all reviewed");
      return { order: order.name, step, result: "all reviewed" };
    }
    mail = buildReview(step, order, items, await shopAddress());
  }

  await send({
    to: order.email,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
    headers: { "List-Unsubscribe": `<${mail.unsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  });
  // Recorded after the send: a failed send leaves the step to be tried again,
  // where recording first would lose it for good.
  await record(order, step, new Date().toISOString());
  return { order: order.name, step, result: "sent" };
}

const LIST = `
query Orders($q: String!, $after: String) {
  orders(first: 50, after: $after, query: $q, sortKey: CREATED_AT) {
    pageInfo { hasNextPage endCursor }
    nodes { ${ORDER_FIELDS} }
  }
}`;

// The daily sweep. Finished orders carry the email-review4 tag and drop out
// of the query, so it only ever reads orders still somewhere in the sequence.
export async function sweep(now = Date.now()) {
  const q = `created_at:>=${config.startDate} -status:cancelled -tag:email-review4`;
  const out = [];
  let after = null;
  do {
    const data = await gql(LIST, { q, after });
    for (const order of data.orders.nodes) {
      const step = dueStep(order, now);
      if (!step) continue;
      try {
        out.push(await sendStep(order, step));
      } catch (err) {
        console.error(order.name, step, err);
        out.push({ order: order.name, step, result: `error: ${err.message}` });
      }
    }
    after = data.orders.pageInfo.hasNextPage ? data.orders.pageInfo.endCursor : null;
  } while (after);
  return out;
}
