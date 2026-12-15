// Fills the generated templates and sends them through Resend.
//
// The templates are written by tools/build-emails.py so they share the shell
// with the Shopify notifications. Their placeholders are a fixed list, not
// Liquid, and anything left unfilled throws rather than going to a customer.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "./config.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const load = (name) => fs.readFileSync(path.join(here, "..", "templates", name), "utf8");
const TEMPLATES = { review: load("review-request.html"), social: load("social.html"), thanks: load("review-thanks.html") };

// The wordmark travels inside every email as an inline attachment, so the
// <img src="cid:aura-logo"> in the shell needs no image host.
const LOGO = {
  filename: "aura.png",
  content: fs.readFileSync(path.join(here, "..", "assets", "logo.png")).toString("base64"),
  content_id: "aura-logo",
};

const escape = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function fill(html, values) {
  return html.replace(/{{\s*([a-z0-9_.]+)\s*}}/g, (m, key) => {
    if (!(key in values)) throw new Error(`Template placeholder with no value: ${key}`);
    return escape(values[key]);
  });
}

// items, if given, repeat the block between <!--ITEM--> and <!--/ITEM-->.
export function render(name, values, items = null) {
  const tpl = TEMPLATES[name];
  if (!tpl) throw new Error(`No template ${name}`);
  const start = tpl.indexOf("<!--ITEM-->");
  const end = tpl.indexOf("<!--/ITEM-->");
  if (start < 0) return fill(tpl, values);
  if (!items) throw new Error(`${name} needs items`);
  const block = tpl.slice(start + "<!--ITEM-->".length, end);
  const rows = items.map((it) => fill(block, it)).join("");
  const shell = tpl.slice(0, start) + "%%ITEMS%%" + tpl.slice(end + "<!--/ITEM-->".length);
  return fill(shell, values).replace("%%ITEMS%%", rows);
}

export async function send({ to, subject, html, text, headers, from, force = false }) {
  if (config.dryRun && !force) {
    console.log(`[dry run] would send "${subject}" to ${to}`);
    return { id: "dry-run" };
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env.RESEND_API_KEY || ""}`,
    },
    body: JSON.stringify({
      from: from || config.from,
      reply_to: config.replyTo,
      to: [to],
      subject,
      html,
      text,
      headers,
      attachments: html && html.includes("cid:aura-logo") ? [LOGO] : undefined,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Resend ${res.status}: ${JSON.stringify(data)}`);
  return data;
}
