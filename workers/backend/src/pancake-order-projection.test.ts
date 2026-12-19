import assert from "node:assert/strict";
import test from "node:test";
import { mapPancakeOrderStatus, persistPancakeOrderProjection } from "./pancake-order-projection.ts";

test("COD stays payment-pending until Pancake reports money collected", () => {
  assert.deepEqual(mapPancakeOrderStatus(0, "cod"), {
    storefrontStatus: "pending_payment",
    paymentStatus: "pending",
    fulfillmentStatus: "pending",
  });
  assert.equal(mapPancakeOrderStatus(1, "cod").paymentStatus, "pending");
  assert.equal(mapPancakeOrderStatus(20, "cod").paymentStatus, "pending");
  assert.equal(mapPancakeOrderStatus(2, "cod").paymentStatus, "pending");
  assert.equal(mapPancakeOrderStatus(16, "cod").paymentStatus, "paid");
});

test("Pancake projection stores storefront-readable minor-unit amounts", async () => {
  let sql = "";
  let values: readonly unknown[] = [];
  await persistPancakeOrderProjection(
    {
      query: async (statement, parameters) => {
        sql = statement;
        values = parameters ?? [];
        return { rows: [], rowCount: 1 };
      },
    },
    {
      organizationId: "org-1",
      shopId: "430189493",
      externalOrderId: "pancake-1",
      idempotencyKey: "checkout-1",
      customerEmail: "Customer@Example.test",
      customerName: "Customer",
      customerPhone: "+639171234567",
      paymentMethod: "cod",
      pancakeStatus: 0,
      pancakeStatusName: "New",
      currencyCode: "PHP",
      items: [{ id: "v-1", title: "V-Black EA", quantity: 1, unitPrice: 2991 }],
      shippingAddress: { fullName: "Customer", address: "Main street" },
      shippingFee: 0,
      totalDiscount: 0,
    },
  );
  assert.match(sql, /pancake_order_read_projection/);
  assert.equal(values[4], "customer@example.test");
  assert.equal(values[14], 299100);
  assert.equal(values[17], 299100);
  assert.match(String(values[18]), /299100/);
});
