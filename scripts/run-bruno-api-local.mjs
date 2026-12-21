#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import process from "node:process";
import { withLocalWorker } from "./bruno-local-runtime.mjs";

withLocalWorker(({ workerUrl }) => {
  const result = spawnSync("pnpm", ["test:api"], {
    cwd: process.cwd(),
    env: { ...process.env, API_URL: workerUrl, NEXT_PUBLIC_API_URL: workerUrl },
    stdio: "inherit",
  });
  return result.status ?? 1;
}).then((status) => {
  process.exitCode = status;
}).catch((error) => {
  console.error(`[bruno-local] ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
