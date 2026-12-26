import assert from "node:assert/strict";
import test from "node:test";
import { mapPancakeGatewayPayload, sanitizeGatewayHeaders } from "./api-gateway.ts";

test("gateway headers retain safe metadata and drop vendor transport details", () => {
  const headers = sanitizeGatewayHeaders(new Headers({
    "Content-Type": "application/json",
    "X-Request-ID": "req-1",
    "X-Pancake-Request-ID": "provider-1",
    "X-Api-Key": "secret",
    "Server": "vendor",
    "Connection": "keep-alive",
  }), "https://preview.example");

  assert.equal(headers.get("content-type"), "application/json");
  assert.equal(headers.get("x-request-id"), "req-1");
  assert.equal(headers.get("x-pancake-request-id"), null);
  assert.equal(headers.get("x-api-key"), null);
  assert.equal(headers.get("server"), null);
  assert.equal(headers.get("connection"), null);
  assert.equal(headers.get("access-control-allow-origin"), "https://preview.example");
});

test("gateway payload mapping returns collection records without credentials", () => {
  assert.deepEqual(
    mapPancakeGatewayPayload({ items: [{ id: 1, token: "secret", name: "Buyer" }] }),
    [{ id: 1, name: "Buyer" }],
  );
});
