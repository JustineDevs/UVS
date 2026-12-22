const { readdirSync } = require("node:fs");
const os = require("node:os");
const { join, relative, sep } = require("node:path");
const { spawn } = require("node:child_process");

function collectTests(directory) {
  const entries = readdirSync(directory, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return collectTests(path);
    if (!/\.test\.(?:c|m)?tsx?$/.test(entry.name)) return [];
    // Integration tests require external services and belong to the E2E/integration lane.
    if (entry.name.includes(".integration.test.") || path.includes(`${sep}__tests__${sep}`)) return [];
    return [path];
  });
}

const tests = collectTests(join(__dirname, "..", "src"))
  .sort((a, b) => relative(process.cwd(), a).localeCompare(relative(process.cwd(), b)));

const tsxCli = require.resolve("tsx/cli", { paths: [join(__dirname, "..")] });

function resolveConcurrency(configuredValue, testCount, availableParallelism = os.availableParallelism()) {
  const detectedDefault = Math.min(8, Math.max(2, Math.floor(availableParallelism / 2)));
  const configuredConcurrency = Number(configuredValue ?? detectedDefault);
  const fallback = Number.isInteger(detectedDefault) && detectedDefault > 0 ? detectedDefault : 2;
  const selected = Number.isInteger(configuredConcurrency) && configuredConcurrency > 0
    ? configuredConcurrency
    : fallback;
  return Math.min(selected, testCount || 1);
}

const concurrency = resolveConcurrency(process.env.UVS_WEB_TEST_CONCURRENCY, tests.length);
const children = new Set();

function stopChildren(signal) {
  for (const child of children) {
    try {
      child.kill(signal);
    } catch {
      // The child may have exited between the signal and cleanup.
    }
  }
}

function runTest(test) {
  return new Promise((resolve) => {
    const displayPath = relative(process.cwd(), test);
    console.log(`[web-tests] start ${displayPath}`);
    const child = spawn(
      process.execPath,
      [tsxCli, "--test", "--test-concurrency=1", test],
      { stdio: "inherit", env: process.env },
    );
    children.add(child);
    let settled = false;
    const finish = (code, signal) => {
      if (settled) return;
      settled = true;
      children.delete(child);
      const exitCode = code ?? 1;
      if (exitCode !== 0) {
        console.error(`[web-tests] failed ${displayPath}: status=${exitCode} signal=${signal ?? "none"}`);
      }
      resolve(exitCode);
    };
    child.once("error", (error) => {
      console.error(`[web-tests] spawn failed for ${displayPath}: ${error.message}`);
      finish(1);
    });
    child.once("close", finish);
  });
}

async function runAll() {
  let cursor = 0;
  let failed = false;
  async function worker() {
    while (!failed && cursor < tests.length) {
      const test = tests[cursor++];
      if ((await runTest(test)) !== 0) {
        failed = true;
        stopChildren("SIGTERM");
      }
    }
  }
  console.log(`[web-tests] running ${tests.length} test file(s) with concurrency=${concurrency}`);
  await Promise.all(Array.from({ length: concurrency }, worker));
  return failed ? 1 : 0;
}

if (require.main === module) {
  process.on("SIGINT", () => stopChildren("SIGINT"));
  process.on("SIGTERM", () => stopChildren("SIGTERM"));
  runAll().then((code) => process.exit(code));
}

module.exports = { resolveConcurrency };
