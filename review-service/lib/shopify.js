// Admin GraphQL, with either kind of credential Shopify hands out.
//
// A store-created custom app gives a permanent shpat_ token. An app made in
// the Dev Dashboard gives a client id and secret instead, which trade for a
// token that lasts a day, so that one is fetched and cached per instance.

import { config } from "./config.js";

let cached = { token: null, expires: 0 };

async function accessToken() {
  if (process.env.SHOPIFY_ADMIN_TOKEN) return process.env.SHOPIFY_ADMIN_TOKEN;
  if (cached.token && Date.now() < cached.expires) return cached.token;
  const id = process.env.SHOPIFY_CLIENT_ID;
  const secret = process.env.SHOPIFY_CLIENT_SECRET;
  if (!id || !secret) throw new Error("Set SHOPIFY_ADMIN_TOKEN, or SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET");
  const res = await fetch(`https://${config.shopDomain()}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: id, client_secret: secret }),
  });
  if (!res.ok) throw new Error(`Shopify token exchange failed: ${res.status} ${await res.text()}`);
  const data = await res.json();
  cached = { token: data.access_token, expires: Date.now() + ((data.expires_in || 86399) - 300) * 1000 };
  return cached.token;
}

export async function gql(query, variables = {}) {
  const res = await fetch(`https://${config.shopDomain()}/admin/api/${config.apiVersion}/graphql.json`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-shopify-access-token": await accessToken() },
    body: JSON.stringify({ query, variables }),
  });
  const data = await res.json();
  if (!res.ok || data.errors) throw new Error(`Shopify: ${res.status} ${JSON.stringify(data.errors || data)}`);
  return data.data;
}

// A mutation can succeed at the HTTP level and still refuse the write.
export function check(payload, label) {
  const errs = payload?.userErrors || [];
  if (errs.length) throw new Error(`${label}: ${JSON.stringify(errs)}`);
  return payload;
}

export const gid = (type, id) => `gid://shopify/${type}/${id}`;
