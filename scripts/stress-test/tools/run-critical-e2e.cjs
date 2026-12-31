#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..", "..");
// A developer shell often exports NODE_ENV=development. Passing that value
// through to `next build` makes Next.js reject the production build before the
// critical suite can start. Keep the runner's inherited environment otherwise
// intact, but remove this build-only ambient override.
const { NODE_ENV: _nodeEnv, ...baseEnv } = process.env;
// The critical specs use the canonical local storefront/Worker URLs directly.
// The runner therefore owns the normal sandbox ports for each bounded pass;
// cleanup runs before and after the suite so it cannot share a live session.
const e2eWebPort = process.env.PLAYWRIGHT_WEB_PORT || "3000";
const e2eWorkerPort = process.env.CLOUDFLARE_DEV_PORT || "8787";
const isolatedPorts = [e2eWebPort, e2eWorkerPort].filter((port) => /^\d{2,5}$/.test(port));

function ensureProductionBuild() {
  const buildId = path.join(root, "apps", "web", ".next-production", "BUILD_ID");
  if (fs.existsSync(buildId)) return;
  console.log("[critical-e2e] No production storefront artifact found; building it before starting Next.");
  const result = spawnSync("pnpm", ["build"], {
    cwd: root,
    shell: true,
    stdio: "inherit",
    env: { ...baseEnv, UVS_BUILD_REASON: "critical-e2e" },
  });
  if (result.status !== 0) {
    throw new Error("The critical E2E suite requires a successful production build before it can start.");
  }
}

function cleanupRunnerPorts() {
  // cleanup:dev handles workspace-owned processes; this exact-port fallback
  // removes only a listener left by the Playwright webServer supervisor.
  for (const port of isolatedPorts) {
    const owners = spawnSync("fuser", ["-n", "tcp", port], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const pids = String(owners.stdout ?? "")
      .split(/\s+/)
      .filter((value) => /^\d+$/.test(value))
      .map(Number);
    for (const pid of pids) {
      if (pid > 1 && pid !== process.pid) {
        try {
          process.kill(pid, "SIGTERM");
        } catch {
          // The listener may have exited between discovery and cleanup.
        }
      }
    }
  }
}

const cleanup = () => spawnSync("pnpm", ["cleanup:dev"], {
  cwd: root,
  shell: true,
  stdio: "inherit",
});

function run(label, specs, extraEnv = {}) {
  console.log(`\n━━━ ${label} ━━━`);
  cleanupRunnerPorts();
  const env = {
    ...process.env,
    PLAYWRIGHT_SERVER_MODE: "production",
    PLAYWRIGHT_WORKERS: "1",
    PLAYWRIGHT_WEB_PORT: e2eWebPort,
    CLOUDFLARE_DEV_PORT: e2eWorkerPort,
    // Critical browser proof is local deterministic verification. Explicitly
    // override any developer .env.local provider setting so Playwright cannot
    // turn this suite into a Pancake mutation run.
    UVS_STRESS_PROFILE: "local-simulated",
    PANCAKE_ORDER_CREATION_ENABLED: "false",
    ...extraEnv,
  };
  if (!extraEnv.UVS_E2E_LOCAL) delete env.UVS_E2E_LOCAL;
  const result = spawnSync(
    "pnpm",
    ["exec", "playwright", "test", ...specs, "--project=chromium", "--workers=1"],
    { cwd: root, shell: true, stdio: "inherit", env },
  );
  return result.status ?? 1;
}

const commerce = [
  "scripts/stress-test/e2e/flows/full-commerce-journey.spec.ts",
];
const security = [
  "scripts/stress-test/e2e/smoke/storefront-api-security.spec.ts",
  "scripts/stress-test/e2e/smoke/admin-access.spec.ts",
];

let failed = cleanup().status !== 0;
try {
  ensureProductionBuild();
} catch (error) {
  console.error(`[critical-e2e] ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
if (run("Critical commerce and admin E2E (local deterministic identity)", commerce, {
  UVS_E2E_LOCAL: "1",
  UVS_E2E_REAL_SESSION: "1",
}) !== 0) failed = true;
if (cleanup().status !== 0) failed = true;
if (run("Critical API security E2E (real auth boundary)", security, {
  UVS_E2E_LOCAL: "1",
  UVS_E2E_REAL_SESSION: "1",
  UVS_E2E_BOTID_BYPASS: "1",
}) !== 0) failed = true;
if (cleanup().status !== 0) failed = true;
cleanupRunnerPorts();

process.exit(failed ? 1 : 0);
