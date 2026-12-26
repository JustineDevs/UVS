import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const migrationsDirectory = join(scriptDirectory, "..", "supabase", "migrations");
const runnerPath = join(scriptDirectory, "run-migrations.ts");

test("APP migration registry includes every SQL file in deterministic numeric order", () => {
  const runner = readFileSync(runnerPath, "utf8");
  const registry = runner.match(/const MIGRATION_FILES = \[([\s\S]*?)\] as const;/)?.[1];
  assert.ok(registry, "APP runner must declare its reviewed migration registry");
  const registered = [...registry.matchAll(/"([^\"]+\.sql)"/g)].map((match) => match[1]);
  const onDisk = readdirSync(migrationsDirectory).filter((filename) => filename.endsWith(".sql"));
  const compare = (left, right) => left.localeCompare(right, "en", { numeric: true });

  assert.equal(registered.length, onDisk.length);
  assert.deepEqual(registered, [...registered].sort(compare));
  assert.deepEqual(registered, onDisk.sort(compare));
  assert.ok(registered.includes("126_cms_media_storage_cleanup_saga.sql"));
  assert.ok(registered.includes("128_schema_cleanup.sql"));
  assert.ok(registered.includes("129_delivery_event_projection_monotonicity.sql"));
  assert.ok(registered.includes("133_drop_retired_commerce_operations.sql"));
  assert.ok(registered.includes("136_drop_retired_wishlist_storage.sql"));
  assert.ok(registered.includes("137_remove_retired_payment_artifacts.sql"));
  assert.ok(registered.includes("138_pancake_order_read_projection.sql"));
  assert.ok(registered.includes("139_pancake_order_saga_events.sql"));
  assert.ok(registered.includes("140_pancake_order_saga_events_immutable.sql"));
  assert.ok(registered.includes("141_pancake_order_saga_event_consumption.sql"));
  assert.ok(registered.includes("142_remove_retired_provider_identity.sql"));
  assert.equal(new Set(registered).size, registered.length);
});

test("schema setup does not recreate retired objects or duplicate table definitions", () => {
  const seed = readFileSync(join(migrationsDirectory, "..", "seed.sql"), "utf8");
  assert.doesNotMatch(seed, /legacy_import_runs/);

  const tableDefinitions = new Map();
  for (const filename of readdirSync(migrationsDirectory).filter((name) => name.endsWith(".sql"))) {
    const sql = readFileSync(join(migrationsDirectory, filename), "utf8");
    for (const match of sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?([a-z0-9_]+)/gi)) {
      const table = match[1].toLowerCase();
      const files = tableDefinitions.get(table) ?? [];
      files.push(filename);
      tableDefinitions.set(table, files);
    }
  }

  const intentionalRebuilds = new Set(["cms_payment_links"]);
  for (const [table, files] of tableDefinitions) {
    if (files.length > 1 && !intentionalRebuilds.has(table)) {
      assert.fail(`duplicate CREATE TABLE definitions for ${table}: ${files.join(", ")}`);
    }
  }
});

test("migration runner uses the canonical ledger and migrates the retired ledger name", () => {
  const runner = readFileSync(runnerPath, "utf8");
  assert.match(runner, /const MIGRATIONS_TABLE = "platform_schema_migrations"/);
  assert.match(runner, /const LEGACY_MIGRATIONS_TABLE = "legacy_platform_schema_migrations"/);
  assert.match(runner, /ALTER TABLE public\.\$\{LEGACY_MIGRATIONS_TABLE\} RENAME TO \$\{MIGRATIONS_TABLE\}/);
  assert.match(runner, /DROP TABLE public\.\$\{LEGACY_MIGRATIONS_TABLE\}/);
});

test("schema cleanup removes only indexes with canonical replacements", () => {
  const cleanup = readFileSync(join(migrationsDirectory, "128_schema_cleanup.sql"), "utf8");
  for (const indexName of [
    "idx_digital_receipts_webcake_order",
    "idx_payment_attempts_organization_updated",
    "idx_cms_ab_experiments_org_key",
    "cms_payment_links_org_id",
    "idx_cms_category_content_canonical",
  ]) {
    assert.match(cleanup, new RegExp(`DROP INDEX IF EXISTS public\\.${indexName}`));
  }
});

test("COD-only cleanup removes empty provider-era storage", () => {
  const cleanup = readFileSync(join(migrationsDirectory, "137_remove_retired_payment_artifacts.sql"), "utf8");
  for (const table of [
    "cms_payment_links",
    "payment_nango_connections",
    "payment_provider_artifacts",
    "payment_receipts",
    "payment_webhook_security_events",
    "payment_refund_audit",
    "payment_settlement_records",
    "admin_invoice_lifecycle_events",
    "admin_invoices",
  ]) {
    assert.match(cleanup, new RegExp(`DROP TABLE IF EXISTS public\\.${table} CASCADE`));
  }
});

test("delivery event projection is monotonic while retaining late events", () => {
  const migration = readFileSync(
    join(migrationsDirectory, "129_delivery_event_projection_monotonicity.sql"),
    "utf8",
  );
  assert.match(migration, /p_occurred_at\s*>\s*current_last_event_at/);
  assert.match(migration, /IF should_project THEN/);
  assert.match(migration, /-- A late event is still recorded/);
  assert.match(migration, /current_status = 'planned' AND next_status IN \('assigned', 'cancelled'\)/);
  assert.match(migration, /current_status = 'assigned' AND next_status IN \('in_transit', 'cancelled'\)/);
  assert.match(migration, /current_status = 'in_transit' AND next_status IN \('delivered', 'returned'\)/);
  assert.match(migration, /current_status = 'delivered' AND next_status = 'returned'/);
  assert.match(migration, /WHERE id = p_shipment_id\s+AND organization_id = trim\(p_organization_id\)/);
  assert.match(migration, /ON CONFLICT \(organization_id, idempotency_key\)/);
});

test("COD delivery events couple collection and remittance to the tenant-scoped payment", () => {
  const migration = readFileSync(
    join(migrationsDirectory, "152_cod_delivery_payment_lifecycle.sql"),
    "utf8",
  );
  assert.match(migration, /payment_method = 'cod'/);
  assert.match(migration, /collection_state NOT IN \('cod_pending', 'collected'\)/);
  assert.match(migration, /COD payment must be collected before settlement/);
  assert.match(migration, /format\('delivery:%s:%s'/);
  assert.match(migration, /format\('courier-remit:%s'/);
  assert.match(migration, /CREATE TRIGGER delivery_event_cod_payment_lifecycle/);
  assert.match(migration, /CREATE TRIGGER courier_remit_cod_payment_lifecycle/);
});

test("gateway lifecycle acknowledges late terminal events without regression", () => {
  const migration = readFileSync(
    join(migrationsDirectory, "160_gateway_terminal_event_safety.sql"),
    "utf8",
  );
  assert.match(migration, /payment_terminal/);
  assert.match(migration, /collection_state IN \('cancelled', 'failed'\)/);
  assert.match(migration, /Acknowledge late gateway callbacks/);
  assert.match(migration, /collection_state IN \('captured', 'settled', 'refunded'\)/);
});
