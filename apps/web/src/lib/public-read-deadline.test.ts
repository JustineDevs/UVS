import assert from "node:assert/strict";
import test from "node:test";
import { withinPublicReadDeadline } from "./public-read-deadline";

test("returns the read result without leaving a deadline timer active", async () => {
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  let cleared = 0;
  globalThis.setTimeout = ((handler: () => void, _timeout?: number) =>
    originalSetTimeout(handler, _timeout)) as unknown as typeof setTimeout;
  globalThis.clearTimeout = ((handle: ReturnType<typeof setTimeout>) => {
    cleared += 1;
    return originalClearTimeout(handle);
  }) as typeof clearTimeout;
  try {
    assert.equal(await withinPublicReadDeadline(Promise.resolve("ready"), "fallback", 50), "ready");
    assert.equal(cleared, 1);
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
});

test("uses the fallback when a public read exceeds its deadline", async () => {
  assert.equal(
    await withinPublicReadDeadline(new Promise<string>(() => {}), "fallback", 1),
    "fallback",
  );
});
