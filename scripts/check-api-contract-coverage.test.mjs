import test from "node:test";
import assert from "node:assert/strict";
import { collectApiContractCoverage } from "./check-api-contract-coverage.mjs";

test("every declared API route method has a response contract or a documented exception", () => {
  const result = collectApiContractCoverage();
  assert.deepEqual(result.missingResponses, []);
  assert.deepEqual(result.missingRequests, []);
  assert.deepEqual(result.staleExceptions, []);
  assert.deepEqual(result.unreasonedExceptions, []);
  assert.ok(result.routes.length >= 120);
});

test("coverage fails for a route with no response contract or exception", () => {
  const result = collectApiContractCoverage({
    registryText: `export const adminRequestContracts = {} as const;\nexport const adminResponseContracts = {} as const;`,
    exceptions: [],
  });
  assert.equal(result.missingResponses.length, result.routes.length);
});
