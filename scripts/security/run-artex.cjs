#!/usr/bin/env node

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "../..");
const artexDir = path.resolve(process.env.ARTEX_DIR || path.join(root, ".security-tools/artex"));
const envFile = path.join(artexDir, ".env");
const composeFile = path.join(artexDir, "docker-compose.yml");
const overrideFile = path.join(root, "scripts/security/artex-compose.override.yml");
const action = process.argv[2] || "ps";
const groqEnvFile = path.join(root, ".security-tools/groq.env");

function fail(message, code = 1) {
  console.error(`[artex] ${message}`);
  process.exit(code);
}

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const rawLine of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator < 1) continue;
    const name = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[name] === undefined) process.env[name] = value;
  }
}

function configureGroq() {
  loadEnvFile(groqEnvFile);
  const groqApiKey = process.env.GROQ_API_KEY?.trim();
  if (!groqApiKey) fail(`Groq API key missing. Add it to ${path.relative(root, groqEnvFile)}`);

  // ARTEX uses its OpenAI-compatible adapter for Groq.
  process.env.OPENAI_API_KEY = groqApiKey;
  process.env.ARTEX_LLM_PROVIDER = "openai";
  process.env.ARTEX_LLM_BASE_URL = "https://api.groq.com/openai/v1";
  process.env.ARTEX_LLM_MODEL = "qwen/qwen3.8-27b";
}

function assertInstallation() {
  if (!fs.existsSync(composeFile)) {
    fail(
      `ARTEX checkout not found at ${artexDir}. Clone it with: git clone --depth 1 https://github.com/BaaRai/ARTEX.git ${path.relative(root, artexDir)}`,
    );
  }
}

function initializeEnv() {
  assertInstallation();
  if (fs.existsSync(envFile)) {
    console.log(`[artex] keeping existing ${path.relative(root, envFile)}`);
    return;
  }

  writeEnv();
  console.log(`[artex] created ${path.relative(root, envFile)} with generated local secrets`);
}

function writeEnv() {
  const token = crypto.randomBytes(32).toString("hex");
  const password = crypto.randomBytes(24).toString("base64url");
  const secretKey = crypto.randomBytes(32).toString("base64");
  fs.writeFileSync(
    envFile,
    [
      "# Local UVS security-tooling configuration. Do not commit.",
      "ARTEX_BIND_ADDR=127.0.0.1",
      "POSTGRES_USER=artex",
      `POSTGRES_PASSWORD=${password}`,
      "POSTGRES_DB=artex",
      `ARTEX_RUNNER_TOKEN=${token}`,
      `ARTEX_SECRET_KEY=${secretKey}`,
      "",
    ].join("\n"),
    { mode: 0o600 },
  );
}

function composeArgs(extra) {
  return [
    "compose",
    "--project-name",
    "uvs-artex",
    "--env-file",
    envFile,
    "-f",
    composeFile,
    "-f",
    overrideFile,
    ...extra,
  ];
}

function run(extra) {
  const result = spawnSync("docker", composeArgs(extra), {
    cwd: artexDir,
    env: process.env,
    stdio: "inherit",
  });
  if (result.error?.code === "ENOENT") fail("Docker is not installed or not on PATH", 127);
  if (result.error) fail(`Docker Compose failed to start: ${result.error.message}`);
  return result.status ?? 1;
}

if (action === "init") {
  initializeEnv();
  process.exit(0);
}

if (action === "rotate") {
  assertInstallation();
  writeEnv();
  console.log(`[artex] rotated local secrets in ${path.relative(root, envFile)}`);
  process.exit(0);
}

assertInstallation();
if (!fs.existsSync(envFile)) {
  initializeEnv();
}
configureGroq();

switch (action) {
  case "config":
    {
      const status = run(["config", "--quiet"]);
      if (status === 0) console.log("[artex] Compose configuration is valid");
      process.exit(status);
    }
    break;
  case "up":
    for (const args of [
      ["build", "artex", "artex-runner"],
      ["--profile", "build-only", "build", "artex-worker", "artex-egress-proxy"],
      ["up", "-d"],
    ]) {
      const status = run(args);
      if (status !== 0) process.exit(status);
    }
    process.exit(0);
    break;
  case "down":
    process.exit(run(["down"]));
    break;
  case "ps":
    process.exit(run(["ps"]));
    break;
  case "logs":
    process.exit(run(["logs", "--tail=120", "artex"]));
    break;
  case "health": {
    const port = process.env.UVS_ARTEX_UI_PORT || "9787";
    fetch(`http://127.0.0.1:${port}/api/health`)
      .then(async (response) => {
        const body = await response.text();
        console.log(`[artex] health ${response.status}: ${body}`);
        process.exitCode = response.ok ? 0 : 1;
      })
      .catch((error) => fail(`health check failed: ${error.message}`));
    break;
  }
  default:
    fail(`unknown action '${action}'. Use init, config, up, down, ps, logs, or health`, 2);
}
