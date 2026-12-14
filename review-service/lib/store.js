// Writes one review into Shopify: the photograph into Files, the review into
// an ee_review metaobject, and a reference to it onto the product so the
// product page can list it.
//
// The metaobject handle is the order and the product, so writing again from
// the same link updates the one review rather than adding a second.

import { config, REVIEW_TYPE } from "./config.js";
import { gql, check, gid } from "./shopify.js";

const STAGE = `
mutation Stage($input: [StagedUploadInput!]!) {
  stagedUploadsCreate(input: $input) {
    stagedTargets { url resourceUrl parameters { name value } }
    userErrors { field message }
  }
}`;

const FILE = `
mutation File($files: [FileCreateInput!]!) {
  fileCreate(files: $files) { files { id } userErrors { field message } }
}`;

const UPSERT = `
mutation Upsert($handle: MetaobjectHandleInput!, $metaobject: MetaobjectUpsertInput!) {
  metaobjectUpsert(handle: $handle, metaobject: $metaobject) {
    metaobject { id handle }
    userErrors { field message }
  }
}`;

const PRODUCT_LIST = `
query P($id: ID!) { product(id: $id) { title metafield(namespace: "aura", key: "reviews") { value } } }`;

const SET = `
mutation Set($m: [MetafieldsSetInput!]!) {
  metafieldsSet(metafields: $m) { userErrors { field message } }
}`;

export async function uploadPhoto(buffer, mimeType, alt) {
  const ext = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
  const filename = `review-${Date.now()}.${ext}`;
  const staged = check(
    (await gql(STAGE, {
      input: [{ resource: "IMAGE", filename, mimeType, httpMethod: "POST", fileSize: String(buffer.length) }],
    })).stagedUploadsCreate,
    "stagedUploadsCreate",
  );
  const target = staged.stagedTargets[0];
  const form = new FormData();
  for (const p of target.parameters) form.append(p.name, p.value);
  form.append("file", new Blob([buffer], { type: mimeType }), filename);
  const up = await fetch(target.url, { method: "POST", body: form });
  if (!up.ok) throw new Error(`Photo upload failed: ${up.status}`);
  const created = check(
    (await gql(FILE, { files: [{ originalSource: target.resourceUrl, contentType: "IMAGE", alt }] })).fileCreate,
    "fileCreate",
  );
  return created.files[0].id;
}

export async function saveReview({ claim, rating, title, body, photoIds = [] }) {
  const productId = gid("Product", claim.p);
  const fields = [
    { key: "rating", value: JSON.stringify({ value: String(rating), scale_min: "1", scale_max: "5" }) },
    { key: "title", value: title },
    { key: "body", value: body },
    { key: "author", value: claim.a || "Verified buyer" },
    { key: "product", value: productId },
    { key: "order_name", value: claim.n || "" },
    { key: "submitted_at", value: new Date().toISOString() },
  ];
  // photo keeps the first, for anything that reads one; photos carries them all.
  if (photoIds.length) {
    fields.push({ key: "photo", value: photoIds[0] });
    fields.push({ key: "photos", value: JSON.stringify(photoIds) });
  }
  const saved = check(
    (await gql(UPSERT, {
      handle: { type: REVIEW_TYPE, handle: `o${claim.o}-p${claim.p}` },
      metaobject: {
        fields,
        capabilities: { publishable: { status: config.autoPublish ? "ACTIVE" : "DRAFT" } },
      },
    })).metaobjectUpsert,
    "metaobjectUpsert",
  );
  const id = saved.metaobject.id;

  const p = await gql(PRODUCT_LIST, { id: productId });
  const list = p.product?.metafield?.value ? JSON.parse(p.product.metafield.value) : [];
  if (!list.includes(id)) {
    list.unshift(id); // newest first on the page
    check(
      (await gql(SET, {
        m: [{ ownerId: productId, namespace: "aura", key: "reviews", type: "list.metaobject_reference", value: JSON.stringify(list) }],
      })).metafieldsSet,
      "metafieldsSet",
    );
  }
  return { id, productTitle: p.product?.title || claim.h };
}
