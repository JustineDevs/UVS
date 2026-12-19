import assert from "node:assert/strict";
import test from "node:test";
import { authorizeResourceContext, resourceContextAllows } from "./resource-context.js";

const grant = {
  staffId: "staff-1", tenantId: "tenant-a", storeId: "store-a", channelId: "web",
  provider: "Webcake", permission: "payments:write",
};

test("resource context requires the same tenant, store, channel, and provider", () => {
  assert.equal(resourceContextAllows(grant, { staffId: "staff-1", tenantId: "tenant-a", storeId: "store-a", channelId: "web", provider: "webcake" }, "payments:write"), true);
  assert.equal(resourceContextAllows(grant, { staffId: "staff-1", tenantId: "tenant-b", storeId: "store-a", channelId: "web", provider: "webcake" }, "payments:write"), false);
  assert.equal(resourceContextAllows(grant, { staffId: "staff-1", tenantId: "tenant-a", storeId: "store-b", channelId: "web", provider: "webcake" }, "payments:write"), false);
  assert.equal(resourceContextAllows(grant, { staffId: "staff-2", tenantId: "tenant-a", storeId: "store-a", channelId: "web", provider: "webcake" }, "payments:write"), false);
  assert.equal(resourceContextAllows(grant, { staffId: "staff-1", tenantId: "tenant-a", storeId: "store-a", channelId: "web", provider: "cod" }, "payments:write"), false);
});

test("wildcard dimensions are explicit and permissions remain deny-by-default", () => {
  const wildcard = { ...grant, storeId: null, channelId: null, provider: null };
  assert.equal(resourceContextAllows(wildcard, { staffId: "staff-1", tenantId: "tenant-a", storeId: "store-b", channelId: "web", provider: "cod" }, "payments:write"), true);
  assert.equal(resourceContextAllows(wildcard, { staffId: "staff-1", tenantId: "tenant-a", storeId: "store-b", channelId: "web", provider: "cod" }, "payments:read"), false);
  assert.equal(authorizeResourceContext([grant], { staffId: "staff-1", tenantId: "tenant-a", storeId: "store-a", channelId: "web", provider: "webcake" }, "payments:read"), null);
});
