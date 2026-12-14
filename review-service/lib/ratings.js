// Writes each product's average and count into Shopify's standard
// reviews.rating and reviews.rating_count metafields, from published reviews
// only. Those two are what Shopify's own product structured data, Google
// and the Shop app read, so a draft never moves a star anywhere.

import { REVIEW_TYPE } from "./config.js";
import { gql, check } from "./shopify.js";

const REVIEWS = `
query Reviews($type: String!, $after: String) {
  metaobjects(type: $type, first: 100, after: $after) {
    pageInfo { hasNextPage endCursor }
    nodes {
      capabilities { publishable { status } }
      product: field(key: "product") { value }
      rating: field(key: "rating") { value }
    }
  }
}`;

const SET = `
mutation Set($m: [MetafieldsSetInput!]!) {
  metafieldsSet(metafields: $m) { userErrors { field message } }
}`;

export async function recomputeRatings() {
  const by = new Map();
  let after = null;
  do {
    const data = await gql(REVIEWS, { type: REVIEW_TYPE, after });
    for (const n of data.metaobjects.nodes) {
      const product = n.product?.value;
      if (!product) continue;
      if (!by.has(product)) by.set(product, []);
      if (n.capabilities?.publishable?.status !== "ACTIVE") continue;
      const r = Number(JSON.parse(n.rating?.value || "{}").value);
      if (r >= 1 && r <= 5) by.get(product).push(r);
    }
    after = data.metaobjects.pageInfo.hasNextPage ? data.metaobjects.pageInfo.endCursor : null;
  } while (after);

  const writes = [];
  for (const [ownerId, list] of by) {
    writes.push({ ownerId, namespace: "reviews", key: "rating_count", type: "number_integer", value: String(list.length) });
    if (list.length) {
      const avg = Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10;
      writes.push({
        ownerId, namespace: "reviews", key: "rating", type: "rating",
        value: JSON.stringify({ value: avg.toFixed(1), scale_min: "1.0", scale_max: "5.0" }),
      });
    }
  }
  for (let i = 0; i < writes.length; i += 25) {
    check((await gql(SET, { m: writes.slice(i, i + 25) })).metafieldsSet, "metafieldsSet");
  }
  return { products: by.size };
}
