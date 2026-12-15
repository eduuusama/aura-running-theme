// Every setting the service reads, in one place, with the defaults it runs on.

const env = process.env;

function required(name) {
  const v = env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export const config = {
  shopDomain: () => required("SHOPIFY_SHOP"), // e.g. smooth-sailing-store-apljc.myshopify.com
  apiVersion: env.SHOPIFY_API_VERSION || "2026-10",
  storefront: (env.STOREFRONT_URL || "https://aura-running.com").replace(/\/$/, ""),
  apiBase: () => required("PUBLIC_API_URL").replace(/\/$/, ""), // this deployment's own URL
  secret: () => required("REVIEW_SECRET"),
  cronSecret: () => env.CRON_SECRET || "",
  flowSecret: () => env.FLOW_SECRET || "",
  from: env.REVIEW_FROM || "Aura Running <hello@aura-running.com>",
  replyTo: env.REVIEW_REPLY_TO || "hello@aura-running.com",
  notify: env.REVIEW_NOTIFY || "", // address told about each new review; empty = nobody
  // The sequence, in days. Social goes this long after the order; the first
  // review ask this long after delivery, or after shipping when no delivery
  // scan ever comes back; each reminder this long after the one before.
  socialAfterOrder: Number(env.SOCIAL_AFTER_ORDER_DAYS || 2),
  socialMaxAge: Number(env.SOCIAL_MAX_AGE_DAYS || 45),
  reviewAfterDelivered: Number(env.REVIEW_AFTER_DELIVERED_DAYS || 2),
  reviewAfterShipped: Number(env.REVIEW_AFTER_SHIPPED_DAYS || 7),
  reminderGap: Number(env.REMINDER_GAP_DAYS || 2),
  // The fourth and final ask waits longer than the reminders before it.
  lastGap: Number(env.LAST_GAP_DAYS || 5),
  // Orders placed before this date get nothing. It reaches back to the first
  // order so the customers who bought before any of this existed are asked
  // too; Shopify only shows an app the last sixty days of orders anyway.
  startDate: env.REVIEW_START_DATE || "2026-10-01",
  skipHandles: (env.SKIP_HANDLES || "").split(",").map((s) => s.trim()).filter(Boolean),
  // Sent once per order the first time a review is saved, whatever the score.
  // A Shopify discount code, created in the admin; empty turns the email off.
  thanksCode: env.REVIEW_THANKS_CODE ?? "REVIEW15",
  autoPublish: env.AUTO_PUBLISH === "true",
  dryRun: env.DRY_RUN === "true",
};

export const STEPS = ["social", "review1", "review2", "review3", "review4"];
export const TAG_OPTOUT = "no-review-emails";
export const REVIEW_TYPE = "aura_product_review";
