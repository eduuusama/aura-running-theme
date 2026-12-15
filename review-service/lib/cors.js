import { config } from "./config.js";

// The review page posts here from the storefront, so only the storefront (and
// the shop's own myshopify domain, for the theme editor preview) may.
export function cors(req, res) {
  const origin = req.headers.origin || "";
  const allowed = [config.storefront, `https://${process.env.SHOPIFY_SHOP || ""}`, "https://www.aura-running.com"];
  if (allowed.includes(origin)) {
    res.setHeader("access-control-allow-origin", origin);
    res.setHeader("vary", "origin");
    res.setHeader("access-control-allow-methods", "POST, OPTIONS");
    res.setHeader("access-control-allow-headers", "content-type");
  }
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return true;
  }
  return false;
}
