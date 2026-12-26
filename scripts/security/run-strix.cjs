#!/usr/bin/env node

const { accessSync, constants, existsSync, readFileSync } = require("node:fs");
const { homedir } = require("node:os");
const { spawnSync } = require("node:child_process");

const cliArgs = process.argv.slice(2);
if (cliArgs[0] === "--") cliArgs.shift();

function loadEnvFile(file) {
  if (!existsSync(file)) return;
  for (const rawLine of readFileSync(file, "utf8").split(/\r?\n/)) {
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

const groqEnvFile = `${process.cwd()}/.security-tools/groq.env`;
loadEnvFile(groqEnvFile);
const groqApiKey = process.env.GROQ_API_KEY?.trim();
if (!groqApiKey) {
  console.error(`[strix] Groq API key missing. Add it to ${groqEnvFile}`);
  process.exit(1);
}

process.env.STRIX_LLM = "openai/qwen/qwen3.8-27b";
process.env.LLM_API_BASE = "https://api.groq.com/openai/v1";
process.env.LLM_API_KEY = groqApiKey;

const localBinary = `${homedir()}/.strix/bin/strix`;
const configuredBinary = process.env.STRIX_BIN?.trim();
const binary = configuredBinary || (existsSync(localBinary) ? localBinary : "strix");

if (!configuredBinary && existsSync(localBinary)) {
  try {
    accessSync(localBinary, constants.X_OK);
  } catch {
    console.error(`Strix is not executable: ${localBinary}`);
    process.exit(126);
  }
}

const args = cliArgs.length
  ? cliArgs
  : ["-n", "-t", ".", "--scan-mode", "quick", "--max-budget", "10"];

console.error(`[strix] running ${binary} ${args.join(" ")}`);
const result = spawnSync(binary, args, {
  cwd: process.cwd(),
  env: process.env,
  stdio: "inherit",
});

if (result.error?.code === "ENOENT") {
  console.error(
    "Strix CLI not found. Install it with `curl -sSL https://strix.ai/install | bash` or set STRIX_BIN.",
  );
  process.exit(127);
}

if (result.error) {
  console.error(`[strix] failed to start: ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 1);
