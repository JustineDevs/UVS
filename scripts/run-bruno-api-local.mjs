#!/usr/bin/env node

/**
 * Run the Bruno Worker contract suite against a local Worker without requiring
 * a separate terminal. Reuse an already healthy local Worker when present;
 * otherwise start a safety-pinned Wrangler process and clean up only that
 * process when Bruno exits.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { config as loadDotenv } from "dotenv";

const root = process.cwd();
const port = Number(process.env.CLOUDFLARE_DEV_PORT || 8787);
const workerUrl = `http://127.0.0.1:${port}`;
const healthUrl = `${workerUrl}/healthz`;
let child = null;
let shuttingDown = false;

if (!existsSync(join(root, ".env.local"))) {
  console.error("[bruno-local] .env.local is required for the local Worker contract suite.");
  process.exit(2);
}

loadDotenv({ path: join(root, ".env.local"), override: true });

function workerIsReady() {
  const result = spawnSync("curl", ["-fsS", "--max-time", "2", healthUrl], {
    cwd: root,
    stdio: "ignore",
  });
  return result.status === 0;
}

function localWorkerEnv() {
  const cliToken = process.env.PANCAKE_CLI_API_KEY?.match(/--token\s+(\S+)/)?.[1];
  return {
    ...process.env,
    CMS_ORGANIZATION_ID: "uvs-preview",
    DEFAULT_ORGANIZATION_ID: "uvs-preview",
    UVS_E2E_LOCAL: "1",
    UVS_STRESS_PROFILE: "local-simulated",
    PANCAKE_ORDER_CREATION_ENABLED: "false",
    ...(cliToken ? { PANCAKE_POS_API_KEY: cliToken } : {}),
    CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_APP_HYPERDRIVE: process.env.APP_DB_URL ?? "",
  };
}

async function waitForWorker() {
  const deadline = Date.now() + Number(process.env.CLOUDFLARE_DEV_WAIT_MS || 120_000);
  while (Date.now() < deadline) {
    if (workerIsReady()) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`local Worker did not respond at ${healthUrl}`);
}

function stopStartedWorker() {
  if (!child?.pid || shuttingDown) return;
  shuttingDown = true;
  if (process.platform === "win32") child.kill("SIGTERM");
  else child.kill("SIGTERM");
}

process.on("SIGINT", () => {
  stopStartedWorker();
  process.exitCode = 130;
});
process.on("SIGTERM", () => {
  stopStartedWorker();
  process.exitCode = 143;
});
process.on("exit", stopStartedWorker);

async function run() {
  const reused = workerIsReady();
  if (!reused) {
    child = spawn("pnpm", [
      "exec", "wrangler", "dev",
      "--config", "wrangler.jsonc",
      "--env", "dev",
      "--local",
      "--show-interactive-dev-session=false",
      "--ip", "127.0.0.1",
      "--port", String(port),
      "--inspector-port", "0",
      "--var", "UVS_E2E_LOCAL:1",
      "--var", "UVS_STRESS_PROFILE:local-simulated",
      "--var", "PANCAKE_ORDER_CREATION_ENABLED:false",
      "--var", "CMS_ORGANIZATION_ID:uvs-preview",
      "--var", "DEFAULT_ORGANIZATION_ID:uvs-preview",
    ], {
      cwd: root,
      env: localWorkerEnv(),
      stdio: "inherit",
    });
    child.once("error", (error) => {
      console.error(`[bruno-local] failed to start Wrangler: ${error.message}`);
      process.exitCode = 1;
    });
    await waitForWorker();
    console.error(`[bruno-local] started a temporary Worker at ${workerUrl}`);
  } else {
    console.error(`[bruno-local] reusing the healthy Worker at ${workerUrl}`);
  }

  const result = spawnSync("pnpm", ["test:api"], {
    cwd: root,
    env: { ...process.env, API_URL: workerUrl, NEXT_PUBLIC_API_URL: workerUrl },
    stdio: "inherit",
  });
  process.exitCode = result.status ?? 1;
  stopStartedWorker();
}

run().catch((error) => {
  console.error(`[bruno-local] ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
  stopStartedWorker();
});
