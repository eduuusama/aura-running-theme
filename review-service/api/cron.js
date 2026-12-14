// Daily: send whatever step of the sequence is due on each order, then
// refresh the star averages. Vercel's cron calls this with CRON_SECRET as a
// bearer token. Shopify Flow sends most steps on time through /api/step;
// this catches the rest, and the orders from before any of it existed.

import { config } from "../lib/config.js";
import { sweep } from "../lib/sequence.js";
import { recomputeRatings } from "../lib/ratings.js";

export default async function handler(req, res) {
  const secret = config.cronSecret();
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: "unauthorised" });
  }
  try {
    const sent = await sweep();
    const ratings = await recomputeRatings();
    console.log(JSON.stringify({ sent, ratings }));
    return res.status(200).json({ sent, ratings });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: String(err.message || err) });
  }
}
