// Pancake webhook authentication in this Worker is an exact token comparison.
// It accepts the provider's callback token in the callback-token header.
const interpolatedToken = bru.interpolate("{{pancakeWebhookToken}}");
const token = interpolatedToken && !interpolatedToken.includes("{{")
  ? interpolatedToken
  : bru.getSecretVar("pancakeWebhookToken") || bru.getEnvVar("pancakeWebhookToken");
if (!token || token.startsWith("CHANGE_ME_")) {
  throw new Error("Set pancakeWebhookToken in the local Bruno environment before running Pancake cases");
}
req.setHeader("x-callback-token", token);
req.setHeader("x-pancake-event-id", bru.getVar("event_id"));
