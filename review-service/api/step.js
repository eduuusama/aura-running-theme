// Called by Shopify Flow's "Send HTTP request" action:
//
//   POST /api/step
//   x-ee-flow-secret: <FLOW_SECRET>
//   { "order_id": "{{order.id}}", "step": "social" | "review1" | "review2" | "review3" | "review4" }
//
// Flow's own Wait steps do the timing, so this sends the step it is asked
// for as long as the order's record allows it: never twice, never a reminder
// before the ask it follows, never to someone who opted out.

import { config } from "../lib/config.js";
import { fetchOrder, sendStep } from "../lib/sequence.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const secret = config.flowSecret();
  if (!secret || req.headers["x-ee-flow-secret"] !== secret) return res.status(401).json({ error: "unauthorised" });
  const input = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  if (!input.order_id || !input.step) return res.status(400).json({ error: "order_id and step are required" });
  try {
    const order = await fetchOrder(input.order_id);
    if (!order) return res.status(404).json({ error: "no such order" });
    const result = await sendStep(order, input.step);
    console.log(JSON.stringify(result));
    // 200 even when nothing was sent: Flow retries a failure, and "already
    // sent" is not one.
    return res.status(200).json(result);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: String(err.message || err) });
  }
}
