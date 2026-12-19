import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import process from "node:process";

const root = process.cwd();
const collection = join(root, "collections", "uvs-api");
const localEnvPath = join(root, ".env.local");

function readLocalEnv() {
  const values = new Map();
  for (const line of readFileSync(localEnvPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    values.set(match[1], value);
  }
  return values;
}

const values = readLocalEnv();
const pancakeToken = values.get("PANCAKE_CLI_API_KEY")?.match(/--token\s+(\S+)/)?.[1]
  ?? values.get("PANCAKE_POS_API_KEY")
  ?? "";
if (!values.get("HITPAY_SALT") || !pancakeToken) {
  console.error("Local Bruno state matrix requires HITPAY_SALT and a Pancake callback token in .env.local.");
  process.exit(2);
}

const tempCollection = mkdtempSync(join(tmpdir(), "uvs-bruno-state-"));
try {
  cpSync(collection, tempCollection, { recursive: true });
  const envPath = join(tempCollection, "environments", "local.bru");
  let environment = readFileSync(envPath, "utf8")
    .replace("CHANGE_ME_LOCAL_HITPAY_SALT", values.get("HITPAY_SALT"))
    .replace("CHANGE_ME_LOCAL_PANCAKE_WEBHOOK_TOKEN", pancakeToken)
    // Bruno's CLI treats vars:secret as external secret-provider references.
    // The temporary local runner uses a private, deleted environment file so
    // the same values can be exercised without putting credentials in argv.
    .replace(/\nvars:secret \[\n  hitpaySalt,\n  pancakeWebhookToken\n\]\n?/, "\n");
  writeFileSync(envPath, environment, { mode: 0o600 });

  const result = spawnSync("npx", [
    "--yes", "@usebruno/cli", "run", "state-matrix", "-r",
    "--env", "local",
    "--csv-file-path", "state-matrix/data/state-matrix.csv",
    "--sandbox=developer",
    "--reporter-skip-all-headers",
  ], { cwd: tempCollection, stdio: "inherit" });
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(tempCollection, { recursive: true, force: true });
}
