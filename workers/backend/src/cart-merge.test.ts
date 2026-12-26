import assert from "node:assert/strict";
import test from "node:test";
import type { WorkerDatabaseClient } from "./database.ts";
import { mergeInCommerceDatabase } from "./cart-merge.ts";

test("cart merge validates all distinct variants with one catalog query", async () => {
  const statements: Array<{ sql: string; values: readonly unknown[] }> = [];
  const database = {
    async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) {
      statements.push({ sql, values });
      if (sql.includes("SELECT id, email, currency_code, metadata")) {
        return { rows: [{ id: "cart_1", email: "buyer@example.com", currency_code: "php", metadata: {} }] as unknown as T[], rowCount: 1 };
      }
      if (sql.includes("SELECT id, variant_id, quantity")) {
        return { rows: [{ id: "line_1", variant_id: "v_existing", quantity: 1 }] as unknown as T[], rowCount: 1 };
      }
      if (sql.includes("WITH requested(variant_id, quantity)")) {
        return {
          rows: [
            { product_id: "p_existing", product_title: "Existing", product_handle: "existing", product_description: null, thumbnail: null, variant_id: "v_existing", variant_title: "Standard", variant_sku: "EX-1", allow_backorder: false, unit_price: "100", available_quantity: 10 },
            { product_id: "p_guest", product_title: "Guest", product_handle: "guest", product_description: null, thumbnail: null, variant_id: "v_guest", variant_title: "Standard", variant_sku: "GU-1", allow_backorder: false, unit_price: "200", available_quantity: 10 },
          ] as unknown as T[],
          rowCount: 2,
        };
      }
      return { rows: [] as unknown as T[], rowCount: 1 };
    },
    async end() {},
  } as unknown as WorkerDatabaseClient;

  assert.equal(
    await mergeInCommerceDatabase(database, "cart_1", "buyer@example.com", "merge-key-123456789", [
      { variantId: "v_existing", quantity: 2 },
      { variantId: "v_guest", quantity: 1 },
    ]),
    "merged",
  );
  const catalogQueries = statements.filter((statement) => statement.sql.includes("WITH requested(variant_id, quantity)"));
  assert.equal(catalogQueries.length, 1);
  assert.match(catalogQueries[0].sql, /unnest\(\$1::text\[\], \$2::integer\[\]\)/);
  assert.deepEqual(catalogQueries[0].values.slice(0, 2), [["v_existing", "v_guest"], [3, 1]]);
});
