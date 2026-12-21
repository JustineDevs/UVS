const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { loadMonorepoRootEnv } = require("./load-monorepo-root-env.cjs");

function withEnvironment(values, callback) {
  const previous = new Map(
    Object.keys(values).map((key) => [key, process.env[key]]),
  );
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    return callback();
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("local development env overrides stale inherited Worker routing", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "uvs-env-contract-"));
  const configDir = path.join(root, "apps", "web");
  fs.mkdirSync(configDir, { recursive: true });
  fs.writeFileSync(
    path.join(root, ".env.local"),
    "API_URL=http://127.0.0.1:8787\nNEXT_PUBLIC_API_URL=http://127.0.0.1:8787\n",
  );
  withEnvironment(
    {
      NODE_ENV: "development",
      API_URL: "https://stale-worker.example",
      NEXT_PUBLIC_API_URL: "https://stale-worker.example",
    },
    () => {
      loadMonorepoRootEnv(configDir);
      assert.equal(process.env.API_URL, "http://127.0.0.1:8787");
      assert.equal(process.env.NEXT_PUBLIC_API_URL, "http://127.0.0.1:8787");
    },
  );
  fs.rmSync(root, { recursive: true, force: true });
});

test("production env preserves injected deployment routing", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "uvs-env-contract-"));
  const configDir = path.join(root, "apps", "web");
  fs.mkdirSync(configDir, { recursive: true });
  fs.writeFileSync(
    path.join(root, ".env.production"),
    "API_URL=https://repository-default.example\n",
  );
  withEnvironment(
    { NODE_ENV: "production", API_URL: "https://injected-worker.example" },
    () => {
      loadMonorepoRootEnv(configDir);
      assert.equal(process.env.API_URL, "https://injected-worker.example");
    },
  );
  fs.rmSync(root, { recursive: true, force: true });
});

test("local production builds keep the local Worker boundary", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "uvs-env-contract-"));
  const configDir = path.join(root, "apps", "web");
  fs.mkdirSync(configDir, { recursive: true });
  fs.writeFileSync(
    path.join(root, ".env.local"),
    "API_URL=http://127.0.0.1:8787\nNEXT_PUBLIC_API_URL=http://127.0.0.1:8787\n",
  );
  fs.writeFileSync(
    path.join(root, ".env.production"),
    "API_URL=https://uvs-backend-production.pcg0255.workers.dev\n",
  );
  withEnvironment(
    { NODE_ENV: "production", VERCEL: undefined, VERCEL_ENV: undefined },
    () => {
      loadMonorepoRootEnv(configDir);
      assert.equal(process.env.API_URL, "http://127.0.0.1:8787");
      assert.equal(process.env.NEXT_PUBLIC_API_URL, "http://127.0.0.1:8787");
    },
  );
  fs.rmSync(root, { recursive: true, force: true });
});

test("Vercel preview preserves injected routing before Next sets NODE_ENV", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "uvs-env-contract-"));
  const configDir = path.join(root, "apps", "web");
  fs.mkdirSync(configDir, { recursive: true });
  fs.writeFileSync(
    path.join(root, ".env.local"),
    "API_URL=http://127.0.0.1:8787\nNEXT_PUBLIC_API_URL=http://127.0.0.1:8787\n",
  );
  withEnvironment(
    {
      NODE_ENV: "development",
      VERCEL: "1",
      VERCEL_ENV: "preview",
      API_URL: "https://uvs-backend-preview.pcg0255.workers.dev",
      NEXT_PUBLIC_API_URL: "https://uvs-backend-preview.pcg0255.workers.dev",
    },
    () => {
      loadMonorepoRootEnv(configDir);
      assert.equal(
        process.env.API_URL,
        "https://uvs-backend-preview.pcg0255.workers.dev",
      );
      assert.equal(
        process.env.NEXT_PUBLIC_API_URL,
        "https://uvs-backend-preview.pcg0255.workers.dev",
      );
    },
  );
  fs.rmSync(root, { recursive: true, force: true });
});
