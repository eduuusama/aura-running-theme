import { test } from "node:test";
import assert from "node:assert/strict";

process.env.REVIEW_SECRET = "test-secret";
process.env.PUBLIC_API_URL = "https://reviews.example.com";
process.env.SHOPIFY_SHOP = "example.myshopify.com";
process.env.SKIP_HANDLES = "design-by-josh";

const { sign, verify } = await import("../lib/token.js");
const { dueStep, reviewableItems, buildReview, buildSocial, buildThanks, displayName } = await import("../lib/sequence.js");

const DAY = 86400000;
const T0 = Date.parse("2026-12-01T12:00:00Z");
const iso = (ms) => new Date(ms).toISOString();

test("a token round-trips and an edited one fails", () => {
  const t = sign({ o: "1", p: "2" }, "s");
  assert.deepEqual(verify(t, "s"), { o: "1", p: "2" });
  const mac = t.split(".")[1];
  const forged = Buffer.from(JSON.stringify({ o: "1", p: "3" })).toString("base64url") + "." + mac;
  assert.equal(verify(forged, "s"), null);
  assert.equal(verify(t, "other"), null);
  assert.equal(verify("junk", "s"), null);
});

const order = (over = {}) => ({
  name: "#1042", legacyResourceId: "900", email: "a@b.c", createdAt: iso(T0), cancelledAt: null,
  customer: { legacyResourceId: "77", firstName: "Sam", lastName: "Rivera", tags: [] },
  fulfillments: [], emails: null, ...over,
});
const withLog = (log, over = {}) => order({ emails: { value: JSON.stringify(log) }, ...over });

test("the sequence: social at two days, review two days after delivery, reminders 2, 2 then 5 days apart", () => {
  assert.equal(dueStep(order(), T0 + 1 * DAY), null);
  assert.equal(dueStep(order(), T0 + 2 * DAY), "social");

  const shipped = { fulfillments: [{ createdAt: iso(T0 + 1 * DAY), deliveredAt: iso(T0 + 4 * DAY) }] };
  const afterSocial = withLog({ social: iso(T0 + 2 * DAY) }, shipped);
  assert.equal(dueStep(afterSocial, T0 + 5 * DAY), null);
  assert.equal(dueStep(afterSocial, T0 + 6 * DAY), "review1");

  const r1 = withLog({ social: iso(T0 + 2 * DAY), review1: iso(T0 + 6 * DAY) }, shipped);
  assert.equal(dueStep(r1, T0 + 7 * DAY), null);
  assert.equal(dueStep(r1, T0 + 8 * DAY), "review2");

  const r2 = withLog({ social: "x", review1: iso(T0 + 6 * DAY), review2: iso(T0 + 8 * DAY) }, shipped);
  assert.equal(dueStep(r2, T0 + 10 * DAY), "review3");

  const r3 = withLog({ social: "x", review1: "x", review2: "x", review3: iso(T0 + 10 * DAY) }, shipped);
  assert.equal(dueStep(r3, T0 + 13 * DAY), null);
  assert.equal(dueStep(r3, T0 + 15 * DAY), "review4");

  const r4 = withLog({ social: "x", review1: "x", review2: "x", review3: "x", review4: iso(T0 + 15 * DAY) }, shipped);
  assert.equal(dueStep(r4, T0 + 60 * DAY), null);
});

test("no delivery scan: the first ask waits seven days from shipping", () => {
  const o = withLog({ social: "x" }, { fulfillments: [{ createdAt: iso(T0 + 1 * DAY), deliveredAt: null }] });
  assert.equal(dueStep(o, T0 + 7 * DAY), null);
  assert.equal(dueStep(o, T0 + 8 * DAY), "review1");
});

test("a past order catching up gets one email per run, social first, and no social once it is stale", () => {
  const old = order({ fulfillments: [{ createdAt: iso(T0 + DAY), deliveredAt: iso(T0 + 3 * DAY) }] });
  assert.equal(dueStep(old, T0 + 10 * DAY), "social");
  assert.equal(dueStep(old, T0 + 60 * DAY), "review1");
  assert.equal(dueStep(order({ cancelledAt: iso(T0) }), T0 + 3 * DAY), null);
  assert.equal(dueStep(order({ email: null }), T0 + 3 * DAY), null);
});

const product = (id, handle, status = "ACTIVE") => ({
  legacyResourceId: id, handle, title: handle, status,
  featuredMedia: { preview: { image: { url: `https://cdn.shopify.com/${handle}.jpg?v=1` } } },
});

test("one row per product, refunded, service and draft lines left out", () => {
  const o = { lineItems: { nodes: [
    { currentQuantity: 2, product: product("1", "red-rings") },
    { currentQuantity: 1, product: product("1", "red-rings") },
    { currentQuantity: 0, product: product("2", "blue") },
    { currentQuantity: 1, product: product("3", "design-by-josh") },
    { currentQuantity: 1, product: product("4", "old", "ARCHIVED") },
    { currentQuantity: 1, product: null },
  ] } };
  assert.deepEqual(reviewableItems(o).map((p) => p.handle), ["red-rings"]);
});

test("each review email fills every placeholder, with its own headline, and five links per product", () => {
  for (const step of ["review1", "review2", "review3", "review4"]) {
    const { html, text, subject } = buildReview(step, order(), [product("1", "red-rings"), product("5", "ibiza")], "1 Main St");
    assert.ok(!/{{/.test(html), `${step}: no placeholder left`);
    assert.equal((html.match(/pages\/review\?t=[^"&]+&amp;r=\d/g) || []).length, 10);
    assert.match(html, /Order #1042/);
    assert.match(text, /ibiza: https:\/\/aura-running\.com\/pages\/review\?t=/);
    assert.doesNotMatch(html + text + subject, /—/);
    if (step === "review1") assert.match(html, /Thank you, Sam\./);
    if (step === "review2") assert.match(html, /Got a photo of it\?/);
    if (step === "review3") assert.match(html, /Help the next runner decide\./);
    if (step === "review4") assert.match(html, /One last ask\./);
  }
  const { html } = buildReview("review1", order(), [product("1", "red-rings")], "");
  const t = html.match(/review\?t=([^"&]+)/)[1];
  assert.deepEqual(verify(t, "test-secret"), { o: "900", n: "#1042", p: "1", h: "red-rings", c: "77", a: "Sam R." });
});

test("the social email fills and links both accounts", () => {
  const { html, text } = buildSocial(order(), "1 Main St");
  assert.ok(!/{{/.test(html));
  assert.match(html, /instagram\.com\/aura__running\//);
  assert.match(html, /tiktok\.com\/@aurarrunning/);
  assert.match(text, /Unsubscribe: https:\/\/reviews\.example\.com\/api\/unsubscribe\?t=/);
});

test("no first name reads as a plain thank you and a verified buyer", () => {
  assert.equal(displayName(null), "Verified buyer");
  const { html } = buildReview("review1", order({ customer: null }), [product("1", "x")], "");
  assert.match(html, /Thank you\./);
});

test("the thank-you carries the code, the name and an unsubscribe, and says nothing about the score", () => {
  const order = { id: "gid://shopify/Order/1", name: "#1001", email: "a@b.c", customer: { legacyResourceId: "9", firstName: "Ana" } };
  const m = buildThanks(order, "REVIEW15", "1 Main St");
  assert.match(m.html, /REVIEW15/);
  assert.match(m.html, /Thank you, Ana\./);
  assert.match(m.html, /api\/unsubscribe\?t=/);
  assert.doesNotMatch(m.html, /\{\{/);
  assert.doesNotMatch(m.text, /star/i);
  assert.equal(buildThanks({ ...order, customer: null }, "X", "").html.includes("Thank you."), true);
});
