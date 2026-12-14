// One click out of review emails. Tags the customer no-review-emails, which
// the cron checks, and touches nothing else: their marketing consent and
// their receipts are a separate matter.

import { config, TAG_OPTOUT } from "../lib/config.js";
import { verify } from "../lib/token.js";
import { gql, check, gid } from "../lib/shopify.js";

const page = (msg) => `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>AURA RUNNING</title>
<body style="margin:0;font-family:Helvetica,Inter,Arial,sans-serif;color:#111113;background:#fff">
<div style="max-width:480px;margin:80px auto;padding:0 24px;text-align:center">
<p style="font-weight:700;letter-spacing:.08em">AURA RUNNING</p><p style="font-size:16px;line-height:24px">${msg}</p>
<p><a href="${config.storefront}" style="color:#5f6265">aura-running.com</a></p></div></body>`;

export default async function handler(req, res) {
  const t = req.query?.t || new URL(req.url, "http://x").searchParams.get("t");
  const claim = verify(t, config.secret());
  res.setHeader("content-type", "text/html; charset=utf-8");
  if (!claim?.c) return res.status(400).send(page("That link is not valid."));
  try {
    const out = await gql(
      `mutation T($id: ID!, $tags: [String!]!) { tagsAdd(id: $id, tags: $tags) { userErrors { field message } } }`,
      { id: gid("Customer", claim.c), tags: [TAG_OPTOUT] },
    );
    check(out.tagsAdd, "tagsAdd");
    return res.status(200).send(page("Done. We will not ask you for a review again."));
  } catch (err) {
    console.error(err);
    return res.status(500).send(page("Something went wrong. Reply to any of our emails and we will take you off by hand."));
  }
}
