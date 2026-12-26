import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}
function requirePattern(source, pattern, description) {
  if (!pattern.test(source)) throw new Error(`Webhook boundary check failed: ${description}`);
}

const workerRouter = read("workers/backend/src/router.ts");
const workerRouteMatches = read("workers/backend/src/route-matches.ts");
const workerWebhook = read("workers/backend/src/webhooks.ts");
const workerIndex = read("workers/backend/src/index.ts");

requirePattern(workerRouteMatches, /path\.match\(\/\^\\\/webhooks\\\/\(pancake\)\$\/\)/, "Pancake webhook route must be registered");
requirePattern(workerRouter, /webhookMatch/, "Pancake webhook match must reach the Worker router");
requirePattern(workerIndex, /handleWorkerWebhookRequest\(/, "Pancake webhook must be handled by the Worker webhook boundary");
requirePattern(workerWebhook, /provider !== "pancake"/, "only the Pancake webhook provider may be accepted");
requirePattern(workerWebhook, /verifyExactWebhookToken\(/, "Pancake webhook must verify the configured token");
requirePattern(workerWebhook, /webhook-persistence/, "Pancake webhook must enqueue durable persistence");
console.log("Pancake webhook boundary: Worker route, token validation, and durable persistence are present.");
