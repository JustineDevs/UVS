import assert from "node:assert/strict";
import test from "node:test";
import { createHmac } from "node:crypto";
import { parseCmsWebhook, verifyCmsWebhookSignature } from "./cms-webhook-policy";

test("CMS webhook accepts publish events and maps the affected slug", () => {
  const event = parseCmsWebhook(JSON.stringify({ event_id: "evt-1", event_type: "content.publish", slug: "about" }));
  assert.deepEqual(event?.eventType, "content.publish");
  assert.ok(event?.paths.includes("/p/about"));
  assert.ok(event?.tags.includes("cms:pages"));
});

test("CMS webhook maps blog lifecycle events to the published blog route", () => {
  const event = parseCmsWebhook(JSON.stringify({ event_id: "evt-blog-1", event_type: "content.publish", kind: "blog", slug: "new-release" }));
  assert.ok(event?.paths.includes("/blog/new-release"));
  assert.equal(event?.paths.includes("/p/new-release"), false);
});

test("CMS webhook rejects unsupported events and unsafe paths", () => {
  assert.equal(parseCmsWebhook(JSON.stringify({ event_id: "evt-1", event_type: "product.updated" })), null);
  const event = parseCmsWebhook(JSON.stringify({ event_id: "evt-2", event_type: "content.archive", paths: ["//evil.example", "/safe"] }));
  assert.ok(event?.paths.includes("/safe"));
  assert.equal(event?.paths.includes("//evil.example"), false);
});

test("CMS webhook signature is exact and timing-safe", () => {
  const body = JSON.stringify({ event_id: "evt-1", event_type: "content.publish" });
  const signature = createHmac("sha256", "secret").update(body).digest("hex");
  assert.equal(verifyCmsWebhookSignature(body, `sha256=${signature}`, "secret"), true);
  assert.equal(verifyCmsWebhookSignature(body, signature.slice(0, -1) + "0", "secret"), false);
  assert.equal(verifyCmsWebhookSignature(body, signature, "wrong"), false);
});
