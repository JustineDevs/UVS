#!/usr/bin/env node

/** Own the local Worker lifecycle for every Bruno verification suite. */
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { config as loadDotenv } from "dotenv";

const root = process.cwd();
const port = Number(process.env.CLOUDFLARE_DEV_PORT || 8787);
const workerUrl = `http://127.0.0.1:${port}`;
const healthUrl = `${workerUrl}/healthz`;

function readLocalEnv() {
  const envPath = join(root, ".env.local");
  if (!existsSync(envPath)) throw new Error(".env.local is required for local Worker contract suites.");
  const values = new Map();
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    values.set(match[1], value);
  }
  return values;
}

function workerIsReady() {
  return spawnSync("curl", ["-fsS", "--max-time", "2", healthUrl], { cwd: root, stdio: "ignore" }).status === 0;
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

export async function withLocalWorker(runSuite) {
  loadDotenv({ path: join(root, ".env.local"), override: true });
  let child = null;
  try {
    if (!workerIsReady()) {
      child = spawn("pnpm", [
        "exec", "wrangler", "dev", "--config", "wrangler.jsonc", "--env", "dev", "--local",
        "--show-interactive-dev-session=false", "--ip", "127.0.0.1", "--port", String(port),
        "--inspector-port", "0", "--var", "UVS_E2E_LOCAL:1", "--var", "UVS_STRESS_PROFILE:local-simulated",
        "--var", "PANCAKE_ORDER_CREATION_ENABLED:false", "--var", "CMS_ORGANIZATION_ID:uvs-preview",
        "--var", "DEFAULT_ORGANIZATION_ID:uvs-preview",
      ], { cwd: root, env: localWorkerEnv(), stdio: "inherit" });
      child.once("error", (error) => console.error(`[bruno-local] failed to start Wrangler: ${error.message}`));
      await waitForWorker();
      console.error(`[bruno-local] started a temporary Worker at ${workerUrl}`);
    } else {
      console.error(`[bruno-local] reusing the healthy Worker at ${workerUrl}`);
    }
    return await runSuite({ workerUrl, localEnv: readLocalEnv() });
  } finally {
    if (child?.pid) child.kill("SIGTERM");
  }
}

export function createStateMatrixCollection(localEnv) {
  const collection = join(root, "collections", "uvs-api");
  const tempCollection = mkdtempSync(join(tmpdir(), "uvs-bruno-state-"));
  const pancakeToken = localEnv.get("PANCAKE_CLI_API_KEY")?.match(/--token\s+(\S+)/)?.[1]
    ?? localEnv.get("PANCAKE_POS_API_KEY") ?? "";
  if (!localEnv.get("HITPAY_SALT") || !pancakeToken) {
    rmSync(tempCollection, { recursive: true, force: true });
    throw new Error("Local Bruno state matrix requires HITPAY_SALT and a Pancake callback token in .env.local.");
  }
  cpSync(collection, tempCollection, { recursive: true });
  const envPath = join(tempCollection, "environments", "local.bru");
  const environment = readFileSync(envPath, "utf8")
    .replace("CHANGE_ME_LOCAL_HITPAY_SALT", localEnv.get("HITPAY_SALT"))
    .replace("CHANGE_ME_LOCAL_PANCAKE_WEBHOOK_TOKEN", pancakeToken)
    .replace(/\nvars:secret \[\n  hitpaySalt,\n  pancakeWebhookToken\n\]\n?/, "\n");
  writeFileSync(envPath, environment, { mode: 0o600 });
  return { path: tempCollection, cleanup: () => rmSync(tempCollection, { recursive: true, force: true }) };
}
