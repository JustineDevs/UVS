import assert from "node:assert/strict";
import test from "node:test";
import { verifyProviderFulfillmentHeld } from "./pancake-sandbox-commerce-canary.mjs";

const env = {
  PANCAKE_POS_API_URL: "https://pos.pages.fm/api/v1",
  PANCAKE_POS_API_KEY: "preview-key",
};

function response(pages) {
  return Response.json({ shops: [{ id: "1943092442", pages }] });
}

test("sandbox canary accepts an explicitly held POS shop", async () => {
  const result = await verifyProviderFulfillmentHeld(
    env,
    async (input) => {
      assert.equal(new URL(input).origin, "https://pos.pages.fm");
      assert.equal(new URL(input).searchParams.get("api_key"), "preview-key");
      return response([{ settings: { auto_create_order: false } }, { settings: { auto_create_order: false } }]);
    },
  );
  assert.deepEqual(result, { pages: 2, autoCreateOrder: false });
});

test("sandbox canary refuses missing or enabled provider fulfillment", async () => {
  await assert.rejects(
    verifyProviderFulfillmentHeld(env, async () => response([{ settings: {} }])),
    /pancake_provider_auto_fulfillment_not_disabled/,
  );
  await assert.rejects(
    verifyProviderFulfillmentHeld(env, async () => response([{ settings: { auto_create_order: true } }])),
    /pancake_provider_auto_fulfillment_not_disabled/,
  );
});
