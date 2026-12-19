#!/usr/bin/env node
/** Verifies the current admin route tree against the checked-in OpenAPI contract. */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const apiRoot = path.join(root, "apps", "web", "src", "app", "api");
const documentPath = path.join(root, ".internal", "internal", "reference", "admin-open-api.yaml");
const documentSource = fs.readFileSync(documentPath, "utf8");

if (/^security:\n/m.test(documentSource)) throw new Error("OpenAPI must not apply global authentication.");
if (!/    ProblemResponse:\n/.test(documentSource) || !/required: \[type, title, status, detail, error, code, requestId, retryable\]/.test(documentSource)) throw new Error("Admin OpenAPI must define the strict problem response schema.");
if (/type: undefined\b/.test(documentSource) || /AdminOperation(Request|Response)/.test(documentSource)) throw new Error("Admin OpenAPI contains a forbidden generic contract.");

function walkRoutes(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) walkRoutes(absolute, out);
    else if (entry.name === "route.ts") out.push(absolute);
  }
  return out;
}

function toApiPath(file) {
  const relative = path.relative(apiRoot, path.dirname(file)).split(path.sep).join("/");
  return "/" + relative.replace(/\[([^\]]+)\]/g, "{$1}");
}

function routeOperations() {
  const result = new Set();
  for (const file of walkRoutes(apiRoot)) {
    const source = fs.readFileSync(file, "utf8");
    const route = toApiPath(file);
    if (!/^\/admin\//.test(route)) continue;
    const methods = [...source.matchAll(/export\s+(?:(?:async\s+)?function|const)\s+(GET|POST|PUT|PATCH|DELETE)\b/g)].map((match) => match[1]);
    if (methods.some((method) => method !== "GET") && !/webhook/i.test(route) && !/(Idempotency-Key|idempotency|workerAdminMutation|proxyWorkerAdminRoute|executeIdempotently)/.test(source)) throw new Error(`Mutation ${route} has no durable idempotency boundary.`);
    for (const method of methods) result.add(`${route} ${method.toLowerCase()}`);
  }
  return result;
}

function documentOperations() {
  const result = new Set();
  const paths = new Set();
  let inPaths = false;
  let currentPath = null;
  for (const line of documentSource.split(/\r?\n/)) {
    if (line === "paths:") { inPaths = true; continue; }
    if (inPaths && line === "components:") break;
    if (!inPaths) continue;
    const pathMatch = /^  (\/[^:]+):$/.exec(line);
    if (pathMatch) { currentPath = pathMatch[1]; if (paths.has(currentPath)) throw new Error(`Duplicate OpenAPI path: ${currentPath}`); paths.add(currentPath); continue; }
    const methodMatch = /^    (get|post|put|patch|delete):$/.exec(line);
    if (methodMatch && currentPath && /^\/admin\//.test(currentPath)) result.add(`${currentPath} ${methodMatch[1]}`);
  }
  return result;
}

const expected = routeOperations();
const actual = documentOperations();
const missing = [...expected].filter((operation) => !actual.has(operation)).sort();
const extra = [...actual].filter((operation) => !expected.has(operation)).sort();
if (missing.length || extra.length) {
  if (missing.length) console.error("[admin-openapi] Missing operations:\n" + missing.join("\n"));
  if (extra.length) console.error("[admin-openapi] Extra operations:\n" + extra.join("\n"));
  process.exit(1);
}

const operationBlocks = documentSource.split(/^    (get|post|put|patch|delete):$/m).slice(1);
const authenticationClasses = new Map();
for (let index = 0; index < operationBlocks.length; index += 2) {
  const block = operationBlocks[index + 1] ?? "";
  if (!/operationId:\s*\S+/.test(block) || !/x-source-path:/.test(block) || !/x-source-sha256:/.test(block) || !/x-permission:/.test(block) || !/x-tenant-scoped:/.test(block) || !/x-idempotency-required:/.test(block) || !/x-idempotency-persisted:/.test(block) || !/x-runtime-statuses:\s*\[[^\]]+\]/.test(block)) throw new Error("Every admin operation needs source, permission, scope, idempotency, and runtime metadata.");
  const authClass = block.match(/^      x-authentication-class: "([a-z0-9-]+)"$/m)?.[1];
  const authStatus = block.match(/^      x-authentication-metadata-status: (explicit|source-inferred|not-documented)$/m)?.[1];
  if (!authClass || !authStatus) throw new Error("Every API operation needs authentication metadata.");
  authenticationClasses.set(authClass, (authenticationClasses.get(authClass) ?? 0) + 1);
  const schemes = { "staff-session": ["StaffSession"], "customer-session": ["CustomerSession"], "cart-capability": ["CartCapability"], "cart-recovery-capability": ["CartRecoveryToken"], "payment-attempt-capability": ["CartCapability", "CheckoutAttemptCapability"], "internal-secret": ["InternalSecret"], "signed-preview-capability": ["PreviewCapability"] }[authClass] ?? [];
  for (const scheme of schemes) if (!new RegExp(`^\\s+- ${scheme}: \\[\\]$`, "m").test(block)) throw new Error(`${authClass} operations must declare ${scheme}.`);
  if (["public", "public-origin-protected", "oauth-callback", "local-e2e-credentials"].includes(authClass) && !/^      security: \[\]$/m.test(block)) throw new Error(`${authClass} operations must declare no auth scheme.`);
  if (/^      x-idempotency-required: true$/m.test(block) && !/^        - name: Idempotency-Key$/m.test(block) && !/webhook/i.test(block)) throw new Error("Mutations must document Idempotency-Key.");
  if (!/application\/problem\+json:[\s\S]*?\$ref: '#\/components\/schemas\/ProblemResponse'/.test(block)) throw new Error("Admin operations must reference ProblemResponse.");
}

const metadataMarkers = (documentSource.match(/x-contract-metadata-status: (?:source-inferred|explicit)/g) ?? []).length;
const operationIds = (documentSource.match(/^      operationId:/gm) ?? []).length;
if (metadataMarkers !== operationIds) throw new Error("OpenAPI metadata markers do not match operations.");
if (!/x-contract-metadata-warning: Permission, tenant scope, and replay fields are static source evidence/.test(documentSource)) throw new Error("OpenAPI must disclose metadata evidence limits.");
const unresolvedSchemas = (documentSource.match(/^      x-contract-status: non-authoritative$/gm) ?? []).length;
const executableSchemas = (documentSource.match(/^      x-contract-status: executable$/gm) ?? []).length;
const heuristicSchemas = (documentSource.match(/^      x-contract-status: heuristic$/gm) ?? []).length;
console.log(`[admin-openapi] ${actual.size} route operations match the checked-in reference; auth classes=${[...authenticationClasses].map(([name, count]) => `${name}:${count}`).join(",")}; schemas executable=${executableSchemas}, heuristic=${heuristicSchemas}, unresolved=${unresolvedSchemas}`);
