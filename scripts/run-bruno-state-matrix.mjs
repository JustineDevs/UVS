#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import process from "node:process";
import { createStateMatrixCollection, withLocalWorker } from "./bruno-local-runtime.mjs";

withLocalWorker(async ({ localEnv }) => {
  const tempCollection = await createStateMatrixCollection(localEnv);
  try {
    const result = spawnSync("npx", [
      "--yes", "@usebruno/cli", "run", "state-matrix", "-r", "--env", "local",
      "--csv-file-path", "state-matrix/data/state-matrix.csv", "--sandbox=developer",
      "--reporter-skip-all-headers",
    ], { cwd: tempCollection.path, stdio: "inherit" });
    return result.status ?? 1;
  } finally {
    tempCollection.cleanup();
  }
}).then((status) => {
  process.exitCode = status;
}).catch((error) => {
  console.error(`[bruno-state-matrix] ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
