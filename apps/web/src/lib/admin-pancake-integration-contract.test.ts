import assert from "node:assert/strict";
import test from "node:test";
import { adminPancakeIntegrationResponseSchema } from "./admin-api-contracts";

test("Pancake catalog quality responses accept the Worker's summary envelope", () => {
  const response = {
    configured: true,
    provider: "pancake_pos",
    resource: "catalog_quality",
    shopId: "1943092442",
    data: [
      {
        productId: "product-1",
        variationId: "variant-1",
        name: "Preview instrument",
        publishable: false,
        issues: ["missing_usable_image"],
        warnings: [],
      },
    ],
    summary: {
      rowsChecked: 1,
      publishableRows: 0,
      blockedRows: 1,
      issueCounts: { missing_usable_image: 1 },
      warningCounts: {},
    },
  };

  const parsed = adminPancakeIntegrationResponseSchema.safeParse(response);
  assert.equal(parsed.success, true, JSON.stringify(parsed.success ? null : parsed.error.issues));
  if (parsed.success) {
    assert.equal(parsed.data.summary?.rowsChecked, 1);
    assert.equal(parsed.data.summary?.blockedRows, 1);
  }
});
