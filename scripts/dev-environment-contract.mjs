export function requireLocalDatabaseUrl(env = process.env) {
  const value = String(env.APP_DB_URL ?? "").trim();
  if (!value) {
    throw new Error(
      "APP_DB_URL is required for pnpm dev. Add the isolated local/preview Postgres connection string to .env.local; production credentials are not valid here.",
    );
  }
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("APP_DB_URL must be a valid Postgres connection URL in .env.local.");
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error("APP_DB_URL must use the postgres:// or postgresql:// scheme in .env.local.");
  }
  return value;
}
