import assert from "node:assert/strict";
import test from "node:test";
import { handleCartReconcileRequest } from "./cart-reconcile.ts";

test("reconciles cart lines from published catalog price and inventory", async () => {
  const response = await handleCartReconcileRequest(
    new Request("https://api.test/store/cart/reconcile", {
      method: "POST",
      body: JSON.stringify({ lines: [{ variantId: "var-1", quantity: 2 }] }),
      headers: { "Content-Type": "application/json" },
    }),
    {
      async query<Row>(_sql: string, values: readonly unknown[] = []) {
        assert.deepEqual(values, [["var-1"]]);
        return {
          rowCount: 1,
          rows: [{
            variant_id: "var-1", product_handle: "canary", product_title: "Canary",
            product_thumbnail: "/canary.jpg", variant_sku: "GTR-1",
            product_metadata: { type: "guitar", finish: "white", starter_kit: ["Gig bag", "Capo"] }, currency_code: "php",
            unit_price: 599700, available_quantity: 3, allow_backorder: false,
          }] as Row[],
        };
      },
      async end() {},
    },
  );
  assert.equal(response.status, 200);
  const payload = (await response.json()) as { cartTotal: number; lines: Array<Record<string, unknown>> };
  assert.equal(payload.cartTotal, 11994);
  assert.equal(payload.lines[0]?.price, 5997);
  assert.equal(payload.lines[0]?.availableQuantity, 3);
  assert.equal(payload.lines[0]?.status, "current");
  assert.deepEqual(payload.lines[0]?.includedItems, ["Gig bag", "Capo"]);
});

test("reconciles a legacy cart line by its SKU alias", async () => {
  let legacySql = "";
  const response = await handleCartReconcileRequest(
    new Request("https://api.test/store/cart/reconcile", {
      method: "POST",
      body: JSON.stringify({ lines: [{ variantId: "SKU-1", quantity: 1 }] }),
      headers: { "Content-Type": "application/json" },
    }),
    {
      async query<Row>(sql: string, values: readonly unknown[] = []) {
        legacySql = sql;
        assert.deepEqual(values, [["SKU-1"]]);
        return {
          rowCount: 1,
          rows: [{
            variant_id: "canonical-1", variant_aliases: ["canonical-1", "SKU-1"],
            product_handle: "canary", product_title: "Canary", product_thumbnail: null,
            variant_sku: "SKU-1", product_metadata: null, currency_code: "php",
            unit_price: 100, available_quantity: 1, allow_backorder: false,
          }] as Row[],
        };
      },
      async end() {},
    },
  );
  assert.equal(response.status, 200);
  assert.match(legacySql, /NULLIF\(v\.sku, ''\) = ANY/);
  const payload = (await response.json()) as { lines: Array<Record<string, unknown>> };
  assert.equal(payload.lines[0]?.variantId, "SKU-1");
  assert.equal(payload.lines[0]?.price, 1);
});

test("fails closed when a requested variant is not published", async () => {
  const response = await handleCartReconcileRequest(
    new Request("https://api.test/store/cart/reconcile", {
      method: "POST", body: JSON.stringify({ lines: [{ variantId: "missing", quantity: 1 }] }),
      headers: { "Content-Type": "application/json" },
    }),
    { async query<Row>() { return { rowCount: 0, rows: [] as Row[] }; }, async end() {} },
  );
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    error: "Catalog reconciliation is temporarily unavailable",
    lines: [{ variantId: "missing", status: "error" }],
  });
});

test("does not reintroduce media from the retired catalog storage project", async () => {
  const response = await handleCartReconcileRequest(
    new Request("https://api.test/store/cart/reconcile", {
      method: "POST",
      body: JSON.stringify({ lines: [{ variantId: "var-legacy", quantity: 1 }] }),
      headers: { "Content-Type": "application/json" },
    }),
    {
      async query<Row>() {
        return {
          rowCount: 1,
          rows: [{
            variant_id: "var-legacy", product_handle: "legacy", product_title: "Legacy",
            product_thumbnail: "https://gvsyfyaqxfrunoghgqiq.supabase.co/storage/v1/object/public/catalog/legacy.jpg",
            variant_sku: "LEGACY-1", product_metadata: null, currency_code: "php",
            unit_price: 100, available_quantity: 1, allow_backorder: false,
          }] as Row[],
        };
      },
      async end() {},
    },
  );
  const payload = (await response.json()) as { lines: Array<Record<string, unknown>> };
  assert.equal(response.status, 200);
  assert.equal("thumbnail" in payload.lines[0]!, false);
});

test("reconciles Pancake variants when the retired local catalog tables are unavailable", async () => {
  let pancakeSql = "";
  const response = await handleCartReconcileRequest(
    new Request("https://api.test/store/cart/reconcile", {
      method: "POST",
      body: JSON.stringify({ lines: [{ variantId: "pancake-var-1", quantity: 1 }] }),
      headers: { "Content-Type": "application/json" },
    }),
    {
      async query<Row>(sql: string, values: readonly unknown[] = []) {
        if (sql.includes("public.product_variant")) throw new Error("legacy catalog tables unavailable");
        pancakeSql = sql;
        assert.deepEqual(values, ["org-1", ["pancake-var-1"]]);
        return {
          rowCount: 1,
          rows: [{
            variant_id: "pancake-var-1", product_handle: "piano-p1", product_title: "Piano",
            product_thumbnail: "https://cdn.test/piano.jpg", variant_sku: "PIANO-1",
            product_metadata: { type: "keyboard" }, currency_code: "PHP100",
            unit_price: "514", available_quantity: 4, allow_backorder: true,
            price_is_major: true,
          }] as Row[],
        };
      },
      async end() {},
    },
    "org-1",
  );
  assert.equal(response.status, 200);
  const payload = (await response.json()) as { cartTotal: number; lines: Array<Record<string, unknown>>; currency: string };
  assert.equal(payload.cartTotal, 514);
  assert.equal(payload.currency, "PHP");
  assert.equal(payload.lines[0]?.price, 514);
  assert.equal(payload.lines[0]?.thumbnail, "https://cdn.test/piano.jpg");
  assert.match(pancakeSql, /checkout_inventory_holds/);
  assert.match(pancakeSql, /GREATEST\(COALESCE\(v\.remain_quantity, 0\)/);
});

test("reconciles a Pancake cart line by SKU or barcode alias", async () => {
  let pancakeSql = "";
  const response = await handleCartReconcileRequest(
    new Request("https://api.test/store/cart/reconcile", {
      method: "POST",
      body: JSON.stringify({ lines: [{ variantId: "POS-SKU-1", quantity: 1 }] }),
      headers: { "Content-Type": "application/json" },
    }),
    {
      async query<Row>(sql: string, values: readonly unknown[] = []) {
        if (sql.includes("public.product_variant")) throw new Error("legacy catalog tables unavailable");
        pancakeSql = sql;
        assert.deepEqual(values, ["org-1", ["POS-SKU-1"]]);
        return {
          rowCount: 1,
          rows: [{
            variant_id: "pancake-var-1", variant_aliases: ["pancake-var-1", "POS-SKU-1", "POS-BARCODE-1"],
            product_handle: "piano-p1", product_title: "Piano", product_thumbnail: null,
            variant_sku: "POS-SKU-1", product_metadata: null, currency_code: "PHP",
            unit_price: "514", available_quantity: 4, allow_backorder: false, price_is_major: true,
          }] as Row[],
        };
      },
      async end() {},
    },
    "org-1",
  );
  assert.equal(response.status, 200);
  assert.match(pancakeSql, /NULLIF\(v\.sku, ''\)=ANY/);
  assert.match(pancakeSql, /NULLIF\(v\.barcode, ''\)=ANY/);
  const payload = (await response.json()) as { lines: Array<Record<string, unknown>> };
  assert.equal(payload.lines[0]?.variantId, "POS-SKU-1");
  assert.equal(payload.lines[0]?.price, 514);
});

test("blocks an out-of-stock Pancake variation instead of silently allowing a backorder", async () => {
  const response = await handleCartReconcileRequest(
    new Request("https://api.test/store/cart/reconcile", {
      method: "POST",
      body: JSON.stringify({ lines: [{ variantId: "pancake-out-of-stock", quantity: 1 }] }),
      headers: { "Content-Type": "application/json" },
    }),
    {
      async query<Row>(sql: string, values: readonly unknown[] = []) {
        if (sql.includes("public.product_variant")) throw new Error("legacy catalog tables unavailable");
        assert.deepEqual(values, ["org-1", ["pancake-out-of-stock"]]);
        return {
          rowCount: 1,
          rows: [{
            variant_id: "pancake-out-of-stock", product_handle: "piano-p1", product_title: "Piano",
            product_thumbnail: null, variant_sku: "PIANO-0", product_metadata: null, currency_code: "PHP",
            unit_price: "514", available_quantity: 0, allow_backorder: false, price_is_major: true,
          }] as Row[],
        };
      },
      async end() {},
    },
    "org-1",
  );
  assert.equal(response.status, 200);
  const payload = (await response.json()) as { lines: Array<Record<string, unknown>> };
  assert.equal(payload.lines[0]?.availableQuantity, 0);
  assert.equal(payload.lines[0]?.status, "over_limit");
});
