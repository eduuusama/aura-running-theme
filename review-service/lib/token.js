// A review link carries who is reviewing what, signed so it cannot be edited
// into a review of a product nobody bought. No expiry: a review written a
// year later is still a verified buyer's review.

import crypto from "node:crypto";

const b64 = (buf) => Buffer.from(buf).toString("base64url");

export function sign(payload, secret) {
  const body = b64(JSON.stringify(payload));
  const mac = b64(crypto.createHmac("sha256", secret).update(body).digest()).slice(0, 32);
  return `${body}.${mac}`;
}

export function verify(token, secret) {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const [body, mac] = token.split(".");
  const want = b64(crypto.createHmac("sha256", secret).update(body).digest()).slice(0, 32);
  const a = Buffer.from(mac || "");
  const b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}
