import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  cartMergePostBodySchema,
  cmsFormSubmissionPayloadSchema,
  cmsBlockSchema,
  complianceEmailParamSchema,
  internalCustomerDataErasureBodySchema,
  internalCustomerDataExportBodySchema,
  commerceCartIdSchema,
  commerceResourceIdSchema,
  storefrontProductSlugSchema,
  storefrontReturnRequestBodySchema,
  storefrontReviewPostBodySchema,
  storefrontReviewsListQuerySchema,
} from "./http-schemas";

describe("http-schemas", () => {
  it("accepts Webcake-compatible resource ids", () => {
    assert.ok(commerceResourceIdSchema.safeParse("prod_01HZABC").success);
    assert.ok(commerceResourceIdSchema.safeParse("variant_01HZ").success);
    assert.ok(!commerceResourceIdSchema.safeParse("nounderscore").success);
    assert.ok(!commerceResourceIdSchema.safeParse("").success);
  });

  it("accepts cart ids", () => {
    assert.ok(commerceCartIdSchema.safeParse("cart_01HZABC").success);
    assert.ok(!commerceCartIdSchema.safeParse("prod_01HZ").success);
    assert.ok(!commerceCartIdSchema.safeParse("cart_").success);
  });

  it("validates compliance email", () => {
    assert.ok(complianceEmailParamSchema.safeParse("a@b.co").success);
    assert.ok(!complianceEmailParamSchema.safeParse("not-an-email").success);
  });

  it("validates cart merge body", () => {
    assert.ok(!cartMergePostBodySchema.safeParse({}).success);
    assert.ok(
      cartMergePostBodySchema.safeParse({
        mergeKey: "x".repeat(20),
        guestLines: [{ variantId: "variant_01ABC", quantity: 2 }],
      }).success,
    );
    assert.ok(
      !cartMergePostBodySchema.safeParse({
        mergeKey: "x".repeat(20),
        guestLines: [{ variantId: "bad", quantity: 1 }],
      }).success,
    );
    assert.ok(!cartMergePostBodySchema.safeParse({
      guestLines: [{ variantId: "variant_01ABC", quantity: 2 }],
    }).success);
  });

  it("validates review list query", () => {
    assert.ok(
      storefrontReviewsListQuerySchema.safeParse({
        productSlug: "guitar",
      }).success,
    );
    assert.ok(
      storefrontReviewsListQuerySchema.safeParse({
        webcakeProductId: "prod_01HZ",
      }).success,
    );
    assert.ok(
      storefrontReviewsListQuerySchema.safeParse({
        productSlug: "guitar",
        cursor: "2026-08-22T08:00:00.000Z",
        limit: 20,
      }).success,
    );
    assert.ok(
      !storefrontReviewsListQuerySchema.safeParse({
        productSlug: "guitar",
        limit: 51,
      }).success,
    );
    assert.ok(!storefrontReviewsListQuerySchema.safeParse({}).success);
  });

  it("validates review post body", () => {
    const ok = storefrontReviewPostBodySchema.safeParse({
      productSlug: "my-product",
      webcakeProductId: "prod_01HZABC",
      body: "Great",
      rating: 5,
      csrfToken: "x".repeat(32),
      formStartedAt: Date.now(),
      proofMediaUrl: "https://example.com/proof.jpg",
    });
    assert.ok(ok.success);
    assert.ok(
      storefrontReviewPostBodySchema.safeParse({
        productSlug: "my-product",
        webcakeProductId: "prod_01HZABC",
        body: "Great",
        rating: 5,
        csrfToken: "x".repeat(32),
        formStartedAt: Date.now(),
        proofMediaUrl: "",
      }).success,
    );
    assert.ok(
      storefrontReviewPostBodySchema.safeParse({
        productSlug: "my-product",
        webcakeProductId: "prod_01HZABC",
        body: "Great",
        rating: 5,
        csrfToken: "x".repeat(32),
        formStartedAt: Date.now(),
        imageUrl: "https://example.com/proof.mp4",
      }).success,
    );
    assert.ok(
      !storefrontReviewPostBodySchema.safeParse({
        productSlug: "",
        webcakeProductId: "prod_01HZ",
        body: "x",
        rating: 5,
      }).success,
    );
  });

  it("validates storefront return request body", () => {
    assert.ok(
      storefrontReturnRequestBodySchema.safeParse({
        orderId: "order_01HZABC",
        note: "Pack carefully",
        items: [
          {
            item_id: "item_01HZABC",
            quantity: 1,
            reason_id: "reason_01HZABC",
            note: "Wrong size",
          },
        ],
      }).success,
    );
    assert.ok(
      !storefrontReturnRequestBodySchema.safeParse({
        orderId: "",
        items: [],
      }).success,
    );
    assert.ok(
      !storefrontReturnRequestBodySchema.safeParse({
        orderId: "order_01HZABC",
        items: [
          { item_id: "item_01HZABC", quantity: 1 },
          { item_id: "item_01HZABC", quantity: 1 },
        ],
      }).success,
    );
  });

  it("validates product slug", () => {
    assert.ok(storefrontProductSlugSchema.safeParse("some-handle").success);
    assert.ok(!storefrontProductSlugSchema.safeParse("").success);
  });

  it("limits cms form payload size", () => {
    const big: Record<string, string> = {};
    for (let i = 0; i < 201; i++) {
      big[`k${i}`] = "v";
    }
    assert.ok(!cmsFormSubmissionPayloadSchema.safeParse(big).success);
  });

  it("rejects retired checkout blocks", () => {
    assert.ok(
      !cmsBlockSchema.safeParse({
        id: "blk_01",
        type: "retired_checkout",
        props: { checkoutId: "retired_01" },
      }).success,
    );
  });

  it("validates internal customer export body", () => {
    assert.ok(
      internalCustomerDataExportBodySchema.safeParse({
        customerId: "cus_01HZ",
        email: "u@example.com",
      }).success,
    );
    assert.ok(
      !internalCustomerDataExportBodySchema.safeParse({
        customerId: "x",
        email: "u@example.com",
      }).success,
    );
  });

  it("validates internal customer erasure body with default retainOrderRecords", () => {
    const r = internalCustomerDataErasureBodySchema.safeParse({
      customerId: "cus_01HZ",
      email: "u@example.com",
      confirmationToken: "x".repeat(16),
    });
    assert.ok(r.success);
    assert.equal(r.data.retainOrderRecords, false);
  });
});
