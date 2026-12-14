// "Write a review" on a product page has no email link behind it, so this
// finds the buyer's order instead: the order number and the email on it
// must both match. What comes back is the same signed links the review
// emails carry, one per product on the order, so a review written this way
// is still a verified buyer's and lands on the same metaobject.

import { config } from "../lib/config.js";
import { cors } from "../lib/cors.js";
import { gql } from "../lib/shopify.js";
import { reviewLinks } from "../lib/sequence.js";

const FIND = `
query Find($q: String!) {
  orders(first: 1, query: $q) {
    nodes {
      legacyResourceId name email cancelledAt
      customer { legacyResourceId firstName lastName }
      lineItems(first: 30) { nodes { product { legacyResourceId handle title status featuredMedia { preview { image { url } } } } } }
    }
  }
}`;

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const input = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const number = String(input.order || "").replace(/[^0-9]/g, "");
  const email = String(input.email || "").trim().toLowerCase();
  const nope = () => res.status(404).json({ error: "We could not find that order. Check the number and the email you ordered with." });
  if (!number || !email.includes("@")) return nope();
  try {
    const data = await gql(FIND, { q: `name:#${number}` });
    const order = data.orders.nodes[0];
    if (!order || order.cancelledAt || (order.email || "").toLowerCase() !== email) return nope();
    const seen = new Set();
    const items = order.lineItems.nodes
      .map((l) => l.product)
      .filter((p) => p && p.status === "ACTIVE" && !config.skipHandles.includes(p.handle) && !seen.has(p.handle) && seen.add(p.handle));
    if (!items.length) return nope();
    return res.status(200).json({ items: reviewLinks(order, items) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Something went wrong. Please try again in a minute." });
  }
}
