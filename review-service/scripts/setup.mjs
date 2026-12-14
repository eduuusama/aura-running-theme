// One-off: creates what the service writes into. Safe to run twice; a
// definition that already exists is reported and left alone.
//
//   SHOPIFY_SHOP=... SHOPIFY_ADMIN_TOKEN=... node scripts/setup.mjs

import { gql } from "../lib/shopify.js";
import { REVIEW_TYPE } from "../lib/config.js";

const say = (label, payload) => {
  const errs = payload?.userErrors || [];
  console.log(errs.length ? `${label}: ${errs.map((e) => e.message).join("; ")}` : `${label}: done`);
};

const def = await gql(
  `mutation D($d: MetaobjectDefinitionCreateInput!) {
    metaobjectDefinitionCreate(definition: $d) { metaobjectDefinition { id } userErrors { message } }
  }`,
  {
    d: {
      type: REVIEW_TYPE,
      name: "Review",
      description: "A customer review, written from the link in the review email.",
      displayNameKey: "author",
      access: { storefront: "PUBLIC_READ" },
      capabilities: { publishable: { enabled: true } },
      fieldDefinitions: [
        { key: "rating", name: "Rating", type: "rating", required: true,
          validations: [{ name: "scale_min", value: "1" }, { name: "scale_max", value: "5" }] },
        { key: "title", name: "Title", type: "single_line_text_field" },
        { key: "body", name: "Review", type: "multi_line_text_field", required: true },
        { key: "author", name: "Author", type: "single_line_text_field", required: true },
        { key: "photo", name: "Photo", type: "file_reference",
          validations: [{ name: "file_type_options", value: JSON.stringify(["Image"]) }] },
        { key: "photos", name: "Photos", type: "list.file_reference",
          validations: [{ name: "file_type_options", value: JSON.stringify(["Image"]) }] },
        { key: "product", name: "Product", type: "product_reference", required: true },
        { key: "order_name", name: "Order", type: "single_line_text_field" },
        { key: "submitted_at", name: "Submitted", type: "date_time" },
      ],
    },
  },
);
say("Review metaobject definition", def.metaobjectDefinitionCreate);

let defId = def.metaobjectDefinitionCreate.metaobjectDefinition?.id;
if (!defId) {
  const found = await gql(`query { metaobjectDefinitionByType(type: "${REVIEW_TYPE}") { id } }`);
  defId = found.metaobjectDefinitionByType?.id;
}

const mf = await gql(
  `mutation M($d: MetafieldDefinitionInput!) {
    metafieldDefinitionCreate(definition: $d) { createdDefinition { id } userErrors { message } }
  }`,
  {
    d: {
      namespace: "aura", key: "reviews", name: "Reviews", ownerType: "PRODUCT",
      description: "Reviews of this product, newest first. Written by the review service.",
      type: "list.metaobject_reference",
      validations: [{ name: "metaobject_definition_id", value: defId }],
      access: { storefront: "PUBLIC_READ" },
    },
  },
);
say("Product reviews list metafield", mf.metafieldDefinitionCreate);

for (const key of ["rating", "rating_count"]) {
  const s = await gql(
    `mutation S($k: String!) {
      standardMetafieldDefinitionEnable(ownerType: PRODUCT, namespace: "reviews", key: $k) {
        createdDefinition { id } userErrors { message }
      }
    }`,
    { k: key },
  );
  say(`Standard reviews.${key}`, s.standardMetafieldDefinitionEnable);
}
