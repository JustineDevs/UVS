/**
 * Start the local Worker/storefront stack without legacy API or container
 * processes. Database access is provided to the Worker through
 * the local Hyperdrive connection-string environment variables.
 */
import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";
import { config as loadDotenv } from "dotenv";
import { createRequire } from "node:module";
import { requireLocalDatabaseUrl } from "./dev-environment-contract.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const runtimeDir = join(root, ".uvs-dev-runtime");
const lockPath = join(runtimeDir, "dev-supervisor.json");
const require = createRequire(import.meta.url);
const runtimeLock = require("./uvs-runtime-lock.cjs");
const workerPort = Number(process.env.CLOUDFLARE_DEV_PORT || 8787);
const workerHealthUrl = `http://127.0.0.1:${workerPort}/healthz`;
const children = [];
let shuttingDown = false;
const generatedDevVarsPath = join(root, ".dev.vars");
let generatedDevVars = false;

if (existsSync(join(root, ".env.local"))) {
  // The unified local stack must use the checked-in local environment as its
  // routing and database source of truth. A parent shell may still contain
  // values from a production deploy or an older Worker, and allowing those
  // values to win makes the local storefront silently call the wrong tenant.
  // Keep NODE_ENV process-owned; Worker-specific tenant values are pinned
  // below.
  const inheritedNodeEnv = process.env.NODE_ENV;
  loadDotenv({ path: join(root, ".env.local"), override: true });
  if (inheritedNodeEnv) process.env.NODE_ENV = inheritedNodeEnv;
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function acquireLock() {
  runtimeLock.acquire("dev", { webPort: 3000, workerPort });
  mkdirSync(runtimeDir, { recursive: true });
  writeFileSync(lockPath, `${JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() })}\n`);
}

function releaseLock() {
  try {
    const current = JSON.parse(readFileSync(lockPath, "utf8"));
    if (current.pid === process.pid) rmSync(lockPath, { force: true });
  } catch {
    rmSync(lockPath, { force: true });
  }
  if (generatedDevVars) rmSync(generatedDevVarsPath, { force: true });
  runtimeLock.release();
}

function ensureLocalWorkerSecrets() {
  if (existsSync(generatedDevVarsPath)) return;
  const secretNames = [
    "AUTH_SECRET",
    "CMS_ADMIN_JWT_SECRET",
    "CRON_SECRET",
    "HITPAY_API_KEY",
    "HITPAY_SALT",
    "INTERNAL_API_KEY",
    "JWT_SECRET",
    "PANCAKE_POS_API_KEY",
    "RESEND_API_KEY",
    "RESEND_FROM_EMAIL",
    "SUPABASE_SECRET_KEY",
  ];
  const values = secretNames
    .map((name) => [name, (name === "CMS_ADMIN_JWT_SECRET"
      ? process.env.JWT_SECRET
      : process.env[name])?.trim() ?? ""])
    .filter(([, value]) => value.length > 0)
    .map(([name, value]) => `${name}=${value}`)
    .join("\n");
  if (!values) return;
  writeFileSync(generatedDevVarsPath, `${values}\n`, { mode: 0o600, flag: "wx" });
  generatedDevVars = true;
}

function withHeap(env, heapMb) {
  const option = `--max-old-space-size=${heapMb}`;
  const existing = (env.NODE_OPTIONS || "")
    .replace(/(?:^|\s)--max-old-space-size=\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return { ...env, NODE_OPTIONS: `${existing} ${option}`.trim() };
}

function localWebEnv(heapMb) {
  // Local browsers can accumulate auth, cart, and preview cookies while
  // iterating. Keep the dev server usable until those cookies are cleared.
  const env = withHeap({ ...process.env, NODE_ENV: "development" }, heapMb);
  const existing = env.NODE_OPTIONS || "";
  if (!existing.includes("--max-http-header-size=")) {
    env.NODE_OPTIONS = `${existing} --max-http-header-size=65536`.trim();
  }
  // Keep the local bridge and Wrangler worker on one deterministic signing
  // key. Production deploys receive CMS_ADMIN_JWT_SECRET explicitly; local
  // development may fall back to the existing JWT_SECRET when no separate
  // admin secret has been provisioned.
  if (env.JWT_SECRET?.trim()) env.CMS_ADMIN_JWT_SECRET = env.JWT_SECRET.trim();
  return env;
}

function localWorkerEnv() {
  const localCmsOrganization = "uvs-preview";
  // The POS CLI stores the working shop token in a command-shaped value in
  // local development. Prefer that token when present so local catalog/order
  // checks do not silently use an expired legacy Open API key. Production
  // deployments still receive PANCAKE_POS_API_KEY from their secret store.
  const cliToken = process.env.PANCAKE_CLI_API_KEY?.match(/--token\s+(\S+)/)?.[1];
  return {
    ...localWebEnv(768),
    // Keep the web app and Worker on the same configured Preview tenant.
    // Explicitly pass it because Wrangler's environment vars do not override
    // inherited process values.
    CMS_ORGANIZATION_ID: localCmsOrganization,
    DEFAULT_ORGANIZATION_ID: localCmsOrganization,
    ...(cliToken ? { PANCAKE_POS_API_KEY: cliToken } : {}),
    CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_APP_HYPERDRIVE:
      requireLocalDatabaseUrl(process.env),
  };
}

function spawnPnpm(args, env) {
  const child = spawn("pnpm", args, {
    cwd: root,
    env,
    shell: process.platform === "win32",
    detached: process.platform !== "win32",
    stdio: ["inherit", "pipe", "pipe"],
  });
  children.push(child);
  runtimeLock.update({
    children: children.filter((item) => item.pid).map((item) => item.pid),
    childGroups: children
      .filter((item) => item.pid)
      .map((item) => runtimeLock.processGroupId(item.pid)),
  });
  const prefix = `[${args.at(-1) === "dev" ? args[1] : "worker"}]`;
  for (const [stream, output] of [
    [child.stdout, process.stdout],
    [child.stderr, process.stderr],
  ]) {
    stream?.setEncoding("utf8");
    stream?.on("data", (chunk) => {
      for (const line of String(chunk).split(/\r?\n/))
        if (line) output.write(`${prefix} ${line}\n`);
    });
  }
  child.on("error", (error) => {
    console.error(`[dev] Failed to start ${args.join(" ")}: ${error.message}`);
    void shutdown(1);
  });
  child.on("exit", (code, signal) => {
    if (!shuttingDown && code !== 0 && signal === null) {
      console.error(`[dev] ${args.join(" ")} exited with code ${code}`);
      void shutdown(code || 1);
    }
  });
  return child;
}

async function waitForWorker() {
  const deadline =
    Date.now() + Number(process.env.CLOUDFLARE_DEV_WAIT_MS || 120_000);
  while (Date.now() < deadline) {
    try {
      const response = await fetch(workerHealthUrl);
      if (response.ok) return;
    } catch {
      // The Worker is still compiling or starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(
    `Cloudflare Worker did not respond at ${workerHealthUrl} within the startup timeout.`,
  );
}

async function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    try {
      if (child.pid && process.platform !== "win32")
        process.kill(-child.pid, "SIGTERM");
      else child.kill("SIGTERM");
    } catch {
      // The child may already have exited.
    }
  }
  releaseLock();
  if (code !== 0) process.exitCode = code;
}

try {
  // Validate before spawning either child. Without this preflight, Next starts,
  // Wrangler fails with a provider-specific Hyperdrive error, and the
  // supervisor then terminates a partially started storefront.
  requireLocalDatabaseUrl(process.env);
} catch (error) {
  console.error(`[dev] ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

acquireLock();
ensureLocalWorkerSecrets();
process.on("exit", releaseLock);
process.on("SIGINT", () => void shutdown(0));
process.on("SIGTERM", () => void shutdown(0));

const worker = spawnPnpm(
  [
    "exec",
    "wrangler",
    "dev",
    "--config",
    "wrangler.jsonc",
    "--env",
    "dev",
    "--local",
    "--show-interactive-dev-session=false",
    "--ip",
    "127.0.0.1",
    "--port",
    String(workerPort),
    "--inspector-port",
    "0",
    // Local development must use the deterministic adapter. Keep provider
    // order creation disabled even when real Pancake credentials are present.
    "--var",
    "UVS_E2E_LOCAL:1",
    "--var",
    "UVS_STRESS_PROFILE:local-simulated",
    "--var",
    "PANCAKE_ORDER_CREATION_ENABLED:false",
    // Keep the Wrangler Worker tenant aligned with the web app's local CMS
    // tenant so a page saved by the builder is readable by the storefront.
    "--var",
    `CMS_ORGANIZATION_ID:${process.env.CMS_ORGANIZATION_ID?.trim() || "uvs-preview"}`,
    "--var",
    `DEFAULT_ORGANIZATION_ID:${process.env.CMS_ORGANIZATION_ID?.trim() || "uvs-preview"}`,
  ],
  localWorkerEnv(),
);
spawnPnpm(["--filter", "@universal-music-store/web", "dev"], localWebEnv(1536));

try {
  await waitForWorker();
  console.error(
    `[dev] Worker is ready at ${workerHealthUrl}; storefront is starting.`,
  );
  await new Promise((resolve) => {
    const keepAlive = setInterval(() => {}, 60_000);
    const stop = () => {
      clearInterval(keepAlive);
      resolve();
    };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  });
} catch (error) {
  console.error(
    `[dev] ${error instanceof Error ? error.message : String(error)}`,
  );
  await shutdown(1);
}

void worker;
