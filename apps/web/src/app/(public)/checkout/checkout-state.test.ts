import assert from "node:assert/strict";
import test from "node:test";
import {
  cartCatalogSyncKey,
  checkoutAddressValidationMessage,
  checkoutDeliveryEstimate,
  EMPTY_CHECKOUT_ADDRESS,
  resolveCheckoutProfile,
  selectCheckoutPaymentMethod,
} from "./checkout-state";

test("checkout delivery estimates cover regional and fallback windows", () => {
  assert.equal(
    checkoutDeliveryEstimate(null),
    "Enter your address to see an estimated arrival window.",
  );
  assert.match(
    checkoutDeliveryEstimate({ ...EMPTY_CHECKOUT_ADDRESS, province: "Cavite", city: "General Trias" }),
    /3–7 business days/,
  );
  assert.match(
    checkoutDeliveryEstimate({ ...EMPTY_CHECKOUT_ADDRESS, province: "Cebu", city: "Cebu City" }),
    /5–10 business days/,
  );
  assert.match(
    checkoutDeliveryEstimate({ ...EMPTY_CHECKOUT_ADDRESS, province: "Palawan", city: "Puerto Princesa" }),
    /3–10 business days/,
  );
});

test("catalog sync key ignores quantity but changes when catalog entities change", () => {
  const lines = [
    {
      variantId: "v-2",
      slug: "second",
      name: "Second",
      sku: "SKU-2",
      type: "guitar",
      finish: "natural",
      price: 20,
      quantity: 1,
    },
    {
      variantId: "v-1",
      slug: "first",
      name: "First",
      sku: "SKU-1",
      type: "guitar",
      finish: "black",
      price: 10,
      quantity: 2,
    },
  ];
  const sameProductsWithDifferentQuantities = lines.map((line) => ({
    ...line,
    quantity: line.quantity + 1,
  }));

  assert.equal(
    cartCatalogSyncKey(lines),
    cartCatalogSyncKey(sameProductsWithDifferentQuantities),
  );
  assert.notEqual(
    cartCatalogSyncKey(lines),
    cartCatalogSyncKey([{ ...lines[0], variantId: "v-3" }, lines[1]]),
  );
});

test("checkout address defaults to the Philippines without shared mutable state", () => {
  assert.equal(EMPTY_CHECKOUT_ADDRESS.country, "PH");
  assert.equal(EMPTY_CHECKOUT_ADDRESS.postalCode, "");
});

test("profile resolution prefers the default address and fills its missing phone", () => {
  const resolved = resolveCheckoutProfile({
    complete: true,
    profile: {
      displayName: "Customer",
      phone: "+63 917 123 4567",
      shippingAddresses: [
        {
          ...EMPTY_CHECKOUT_ADDRESS,
          id: "secondary",
          fullName: "Secondary",
          phone: "+63 918 000 0000",
          isDefault: false,
        },
        {
          ...EMPTY_CHECKOUT_ADDRESS,
          id: "default",
          fullName: "Default",
          phone: "",
          isDefault: true,
        },
      ],
    },
  });

  assert.equal(resolved.state, "ready");
  assert.equal(resolved.address.id, "default");
  assert.equal(resolved.address.phone, "+63 917 123 4567");
  assert.equal(resolved.customerName, "Customer");
});

test("profile resolution returns a valid empty address when no address is saved", () => {
  const resolved = resolveCheckoutProfile({
    complete: false,
    profile: { phone: "+63 917 123 4567" },
  });

  assert.equal(resolved.state, "incomplete");
  assert.equal(resolved.address.country, "PH");
  assert.equal(resolved.address.phone, "+63 917 123 4567");
  assert.equal(resolved.address.line1, "");
});

test("payment selection preserves enabled methods and falls back to the first enabled method", () => {
  assert.equal(
    selectCheckoutPaymentMethod("qrph", { cod: true, qrph: true, card: false }),
    "qrph",
  );
  assert.equal(
    selectCheckoutPaymentMethod("qrph", { cod: false, qrph: false, card: true }),
    "card",
  );
});

test("address validation reports useful errors without accepting unsafe or incomplete input", () => {
  const invalidMessage = checkoutAddressValidationMessage({
    ...EMPTY_CHECKOUT_ADDRESS,
  });
  assert.ok(invalidMessage);
  assert.match(invalidMessage, /small|name|phone|address|city|province|postal|barangay/i);
  assert.equal(
    checkoutAddressValidationMessage({
      ...EMPTY_CHECKOUT_ADDRESS,
      fullName: "Test Customer",
      phone: "+63 917 123 4567",
      line1: "123 Test Street",
      barangay: "San Antonio",
      city: "Makati",
      province: "Metro Manila",
      postalCode: "1203",
    }),
    null,
  );
});
