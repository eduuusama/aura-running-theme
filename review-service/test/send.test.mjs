import { test } from "node:test";
import assert from "node:assert/strict";

process.env.REVIEW_SECRET = "s";
process.env.PUBLIC_API_URL = "https://reviews.example.com";
process.env.SHOPIFY_SHOP = "example.myshopify.com";
process.env.SHOPIFY_ADMIN_TOKEN = "shpat_test";
process.env.RESEND_API_KEY = "re_test";

const calls = [];
globalThis.fetch = async (url, init) => {
  const body = JSON.parse(init.body);
  calls.push({ url, body });
  const json = (d) => ({ ok: true, status: 200, json: async () => d, text: async () => JSON.stringify(d) });
  if (url.includes("api.resend.com")) return json({ id: "em_1" });
  const q = body.query;
  if (q.includes("billingAddress")) return json({ data: { shop: { billingAddress: { formatted: ["1 Main St", "New York"] } } } });
  // Product 1 already reviewed, product 5 not.
  if (q.includes("metaobjectByHandle")) return json({ data: { r0: { id: "gid://shopify/Metaobject/1" }, r1: null } });
  if (q.includes("metafieldsSet")) return json({ data: { metafieldsSet: { userErrors: [] } } });
  if (q.includes("tagsAdd")) return json({ data: { tagsAdd: { userErrors: [] } } });
  throw new Error("unexpected call " + q.slice(0, 60));
};

const { sendStep } = await import("../lib/sequence.js");

const product = (id, handle) => ({ legacyResourceId: id, handle, title: handle, status: "ACTIVE", featuredMedia: null });
const order = (log, tags = []) => ({
  id: "gid://shopify/Order/900", name: "#1042", legacyResourceId: "900", email: "a@b.c",
  createdAt: "2026-12-01T00:00:00Z", cancelledAt: null,
  emails: { value: JSON.stringify(log) },
  customer: { legacyResourceId: "77", firstName: "Sam", lastName: "R", tags },
  fulfillments: [{ createdAt: "2026-12-02T00:00:00Z", deliveredAt: "2026-12-04T00:00:00Z" }],
  lineItems: { nodes: [{ currentQuantity: 1, product: product("1", "red") }, { currentQuantity: 1, product: product("5", "ibiza") }] },
});

test("a reminder only carries what is still unreviewed, then is recorded on the order", async () => {
  calls.length = 0;
  const o = order({ social: "x", review1: "2026-12-05T00:00:00Z" });
  const r = await sendStep(o, "review2");
  assert.equal(r.result, "sent");
  const mail = calls.find((c) => c.url.includes("resend")).body;
  assert.equal(mail.subject, "Got a photo of it on the run?");
  assert.match(mail.html, />ibiza</);
  assert.doesNotMatch(mail.html, />red</);
  const set = calls.find((c) => c.body.query?.includes("metafieldsSet")).body.variables.m[0];
  assert.equal(set.namespace, "aura");
  assert.ok(JSON.parse(set.value).review2);
  const tag = calls.find((c) => c.body.query?.includes("tagsAdd")).body.variables.tags;
  assert.deepEqual(tag, ["email-review2"]);
});

test("nothing is sent twice, out of order, or to someone who opted out", async () => {
  calls.length = 0;
  assert.equal((await sendStep(order({ review2: "x", review1: "x" }), "review2")).result, "already sent");
  assert.equal((await sendStep(order({}), "review3")).result, "review2 not sent yet");
  assert.equal((await sendStep(order({ review1: "x", review2: "x" }), "review4")).result, "review3 not sent yet");
  assert.equal((await sendStep(order({}, ["no-review-emails"]), "social")).result, "opted out");
  assert.equal(calls.filter((c) => c.url.includes("resend")).length, 0);
});

test("the sample endpoint refuses a bad secret and never signs a link", async () => {
  process.env.CRON_SECRET = "cron-secret";
  const { default: sample } = await import("../api/sample.js");
  const out = (req) => new Promise((resolve) => {
    const res = { status: (c) => ({ json: (b) => resolve({ code: c, body: b }) }) };
    sample(req, res);
  });
  assert.equal((await out({ method: "POST", headers: {}, body: { to: "a@b.co" } })).code, 401);
  assert.equal((await out({ method: "POST", headers: { authorization: "Bearer cron-secret" }, body: { to: "nope" } })).code, 400);
  calls.length = 0;
  const ok = await out({ method: "POST", headers: { authorization: "Bearer cron-secret" }, body: { to: "me@example.com" } });
  assert.equal(ok.code, 200);
  assert.equal(calls.length, 6);
  for (const c of calls) assert.ok(!/review\?t=/.test(c.body.html), "no signed token in a sample");
});
