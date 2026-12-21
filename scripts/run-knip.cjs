const { spawnSync } = require("node:child_process");

// Knip loads Playwright's project configuration while resolving the repository graph.
// Keep that static-analysis load on the same explicitly non-provider profile used by
// local simulated E2E so a developer's local POS setting cannot make quality checks
// attempt a provider-backed run.
const result = spawnSync(
  "pnpm",
  ["dlx", "knip@6.32.1", "--no-progress", "--reporter", "compact"],
  {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PANCAKE_ORDER_CREATION_ENABLED: "false",
      UVS_STRESS_PROFILE: "local-simulated",
    },
    stdio: "inherit",
  },
);

if (result.error) throw result.error;
process.exit(result.status ?? 1);
