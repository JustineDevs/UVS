#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import process from "node:process";
import { createStateMatrixCollection, withLocalWorker } from "./bruno-local-runtime.mjs";

function run(command, args, env, cwd = process.cwd()) {
  const result = spawnSync(command, args, {
    cwd,
    env,
    stdio: "inherit",
  });
  return result.status ?? 1;
}

async function runStateMatrix(localEnv, workerUrl) {
  const tempCollection = await createStateMatrixCollection(localEnv, workerUrl);
  try {
    return run(
      "npx",
      [
        "--yes",
        "@usebruno/cli",
        "run",
        "state-matrix",
        "-r",
        "--env",
        "local",
        "--csv-file-path",
        "state-matrix/data/state-matrix.csv",
        "--sandbox=developer",
        "--reporter-skip-all-headers",
      ],
      { ...process.env, API_URL: tempCollection.path },
      tempCollection.path,
    );
  } finally {
    tempCollection.cleanup();
  }
}

const includeStateMatrix = process.argv.includes("--state-matrix");

withLocalWorker(async ({ workerUrl, localEnv }) => {
  const apiStatus = run(
    "pnpm",
    ["test:api"],
    { ...process.env, API_URL: workerUrl, NEXT_PUBLIC_API_URL: workerUrl },
  );
  if (apiStatus !== 0 || !includeStateMatrix) return apiStatus;
  return runStateMatrix(localEnv, workerUrl);
})
  .then((status) => {
    process.exitCode = status;
  })
  .catch((error) => {
    console.error(`[bruno-managed] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
