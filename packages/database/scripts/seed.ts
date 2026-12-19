import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import pg from "pg";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const repoRoot = join(__dirname, "../../../");
const envFile = process.env.UVS_ENV_FILE?.trim() || ".env.local";
config({ path: join(repoRoot, envFile), override: true });

/** Application/platform Postgres connection. */
const databaseUrl = process.env.APP_DB_URL;
if (!databaseUrl) {
  console.error(
    "APP_DB_URL is required (application/platform Supabase pooler URI for this schema).",
  );
  process.exit(1);
}

function switchPoolerPort(url: string, port: number): string {
  try {
    const u = new URL(url);
    u.port = String(port);
    return u.toString();
  } catch {
    return url;
  }
}

function isSupabasePooler(url: string): boolean {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return hostname === "pooler.supabase.com" || hostname.endsWith(".pooler.supabase.com");
  } catch {
    return false;
  }
}

const sql = readFileSync(join(__dirname, "../supabase/seed.sql"), "utf-8");

async function runSeed(connectionString: string): Promise<void> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  await client.query(sql);
  await client.end();
}

async function main(): Promise<void> {
  try {
    await runSeed(databaseUrl);
    console.log("Seed completed.");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (isSupabasePooler(databaseUrl)) {
      const currentPort = new URL(databaseUrl).port;
      const altPort = currentPort === "5432" ? 6543 : 5432;
      const altUrl = switchPoolerPort(databaseUrl, altPort);
      console.log(
        `Session pooler (${currentPort}) failed, trying transaction pooler (${altPort})...`,
      );
      try {
        await runSeed(altUrl);
        console.log(`Seed completed (port ${altPort}).`);
        return;
      } catch (e) {
        console.error(
          `Port ${altPort} also failed:`,
          e instanceof Error ? e.message : e,
        );
      }
    }
    console.error("Seed failed:", msg);
    process.exit(1);
  }
}

main();
