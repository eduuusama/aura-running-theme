// Sends the four emails to one address with sample data, from the real sender,
// so the layout and the sender can be checked in a real inbox before any
// customer gets one. Protected by CRON_SECRET. It ignores DRY_RUN, and it
// signs nothing: every link in a sample points at the plain review page, so a
// sample can never be used to file a review.
//
//   curl -X POST <PUBLIC_API_URL>/api/sample -H "Authorization: Bearer <CRON_SECRET>" \
//        -H "content-type: application/json" -d '{"to":"you@example.com"}'

import { config } from "../lib/config.js";
import { send } from "../lib/email.js";
import { buildReview, buildSocial, buildThanks } from "../lib/sequence.js";

const ORDER = {
  legacyResourceId: "0",
  name: "#SAMPLE",
  email: "sample@example.com",
  customer: { firstName: "Alex", lastName: "Runner", legacyResourceId: "0" },
};
const PRODUCT = {
  legacyResourceId: "0",
  handle: "aura-full",
  title: "Aura Full",
  featuredMedia: { preview: { image: { url: "https://cdn.shopify.com/s/files/1/0800/3577/4722/files/aura-full-product-image.jpg?v=1787014381" } } },
};

// Sample links carry no signed token.
const plain = (s) => s.replace(/pages\/review\?t=[^&"\s]+(&amp;r=\d|&r=\d)?/g, "pages/review?p=aura-full");

export default async function handler(req, res) {
  const secret = config.cronSecret();
  if (req.method !== "POST" || !secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: "unauthorised" });
  }
  const to = String(req.body?.to || "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return res.status(400).json({ error: "send {\"to\": \"address\"}" });
  try {
    const address = "";
    const mails = [
      buildReview("review1", ORDER, [PRODUCT], address),
      buildReview("review2", ORDER, [PRODUCT], address),
      buildReview("review3", ORDER, [PRODUCT], address),
      buildReview("review4", ORDER, [PRODUCT], address),
      buildSocial(ORDER, address),
      buildThanks(ORDER, config.thanksCode || "REVIEW15", address),
    ];
    const sent = [];
    for (const m of mails) {
      await send({ to, subject: `[Sample] ${m.subject}`, html: plain(m.html), text: plain(m.text), force: true });
      sent.push(m.subject);
    }
    return res.status(200).json({ sent });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: String(err.message || err) });
  }
}
