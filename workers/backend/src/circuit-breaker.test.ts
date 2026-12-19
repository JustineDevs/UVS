import assert from "node:assert/strict";
import test from "node:test";
import { CircuitBreaker, CircuitOpenError } from "./circuit-breaker.ts";

test("opens after retryable failures and allows a half-open probe", async () => {
  let now = 0;
  const breaker = new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 1000, now: () => now });
  const failure = () => Promise.reject(new Error("upstream"));
  await assert.rejects(() => breaker.execute(failure, () => true));
  await assert.rejects(() => breaker.execute(failure, () => true));
  await assert.rejects(() => breaker.execute(async () => "blocked", () => true), CircuitOpenError);
  now = 1000;
  assert.equal(await breaker.execute(async () => "recovered", () => true), "recovered");
  assert.equal(breaker.currentState, "closed");
});

test("does not open for non-retryable failures", async () => {
  const breaker = new CircuitBreaker({ failureThreshold: 1 });
  await assert.rejects(() => breaker.execute(() => Promise.reject(new Error("validation")), () => false));
  assert.equal(await breaker.execute(async () => "ok", () => true), "ok");
});
