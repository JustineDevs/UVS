import type { WorkerDatabaseClient } from "./database.ts";
import { minorToMajor } from "./money.ts";
import { normalizeCatalogMediaUrl } from "./catalog-media.ts";

type ReconcileInputLine = { variantId: string; quantity: number };
type ReconcileRow = {
  variant_id: string;
  variant_aliases?: string[] | null;
  product_handle: string;
  product_title: string;
  product_thumbnail: string | null;
  variant_sku: string | null;
  product_metadata: Record<string, unknown> | null;
  currency_code: string | null;
  unit_price: string | number | null;
  available_quantity: string | number;
  allow_backorder: boolean;
};

type PancakeReconcileRow = ReconcileRow & {
  price_is_major: boolean;
};

function normalizeCurrencyCode(value: string | null | undefined): string {
  const normalized = (value ?? "").trim().toUpperCase();
  return normalized.match(/^([A-Z]{3})(?:\d+)?$/)?.[1] ?? (normalized || "PHP");
}

function majorFromMinor(value: number, currencyCode: string): number {
  return Math.round(minorToMajor(value, currencyCode) * 1_000_000) / 1_000_000;
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}

function metadataString(metadata: Record<string, unknown> | null, key: string): string {
  const value = metadata?.[key];
  return typeof value === "string" ? value.trim() : "";
}

function metadataList(metadata: Record<string, unknown> | null, keys: string[]): string[] {
  const value = keys.map((key) => metadata?.[key]).find((candidate) => candidate !== undefined);
  if (Array.isArray(value)) {
    return [...new Set(value
      .filter((item): item is string => typeof item === "string" && Boolean(item.trim()))
      .map((item) => item.trim()))];
  }
  if (typeof value !== "string" || !value.trim()) return [];
  const normalized = value.trim();
  if (normalized.startsWith("[")) {
    try {
      return metadataList({ value: JSON.parse(normalized) }, ["value"]);
    } catch {
      return [];
    }
  }
  return [...new Set(normalized.split(",").map((item) => item.trim()).filter(Boolean))];
}

function metadataIncludedItems(metadata: Record<string, unknown> | null): string[] {
  const direct = metadataList(metadata, ["starter_kit", "starterKit", "included_accessories", "includedAccessories"]);
  const trustRaw = metadata?.trust_content_json ?? metadata?.trustContentJson;
  if (typeof trustRaw !== "string" || !trustRaw.trim()) return direct;
  try {
    const trust = JSON.parse(trustRaw) as Record<string, unknown>;
    return metadataList(trust, ["includedAccessories"]).length
      ? metadataList(trust, ["includedAccessories"])
      : direct;
  } catch {
    return direct;
  }
}

function parseInput(value: unknown): ReconcileInputLine[] | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const lines = (value as { lines?: unknown }).lines;
  if (!Array.isArray(lines) || lines.length > 50) return null;
  const parsed: ReconcileInputLine[] = [];
  for (const line of lines) {
    if (!line || typeof line !== "object" || Array.isArray(line)) return null;
    const input = line as { variantId?: unknown; quantity?: unknown };
    if (typeof input.variantId !== "string" || input.variantId.trim().length === 0 || input.variantId.trim().length > 200 || typeof input.quantity !== "number" || !Number.isSafeInteger(input.quantity) || input.quantity < 1 || input.quantity > 999) return null;
    parsed.push({ variantId: input.variantId.trim(), quantity: input.quantity });
  }
  return parsed;
}

export async function handleCartReconcileRequest(request: Request, database: WorkerDatabaseClient, organizationId?: string): Promise<Response> {
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
  let body: unknown;
  try { body = await request.json(); } catch { return json(400, { error: "invalid_json" }); }
  const lines = parseInput(body);
  if (!lines) return json(400, { error: "invalid_cart_lines" });
  if (lines.length === 0) return json(200, { ok: true, reconciledAt: new Date().toISOString(), lines: [], currency: "PHP", cartTotal: 0 });

  const variantIds = [...new Set(lines.map((line) => line.variantId))];
  let legacyRows: ReconcileRow[] = [];
  try {
    const result = await database.query<ReconcileRow>(
    `SELECT v.id AS variant_id,
            ARRAY_REMOVE(ARRAY[v.id::text, NULLIF(v.sku, '')], NULL) AS variant_aliases,
            p.handle AS product_handle, p.title AS product_title,
            p.thumbnail AS product_thumbnail, v.sku AS variant_sku, p.metadata AS product_metadata,
            price_row.currency_code, price_row.amount AS unit_price,
            COALESCE((SELECT SUM(il.stocked_quantity - il.reserved_quantity)
              FROM public.product_variant_inventory_item pvi
              JOIN public.inventory_level il ON il.inventory_item_id = pvi.inventory_item_id AND il.deleted_at IS NULL
             WHERE pvi.variant_id = v.id AND pvi.deleted_at IS NULL), 0) AS available_quantity,
            v.allow_backorder
       FROM public.product_variant v
       JOIN public.product p ON p.id = v.product_id AND p.deleted_at IS NULL AND p.status = 'published'
       LEFT JOIN LATERAL (
         SELECT pr.currency_code, pr.amount
           FROM public.product_variant_price_set pvps
           JOIN public.price pr ON pr.price_set_id = pvps.price_set_id AND pr.deleted_at IS NULL
          WHERE pvps.variant_id = v.id AND pvps.deleted_at IS NULL
            AND (pr.min_quantity IS NULL OR pr.min_quantity <= 1)
            AND (pr.max_quantity IS NULL OR pr.max_quantity >= 1)
          ORDER BY CASE WHEN pr.currency_code = 'php' THEN 0 ELSE 1 END, pr.amount ASC, pr.currency_code
          LIMIT 1
       ) price_row ON true
      WHERE (v.id::text = ANY($1::text[]) OR NULLIF(v.sku, '') = ANY($1::text[]))
        AND v.deleted_at IS NULL`,
      [variantIds],
    );
    legacyRows = result.rows;
  } catch {
    // The storefront can run entirely from the Pancake projection while the
    // retired local product tables are absent. Continue to the source-backed
    // reconciliation path below instead of failing the cart outright.
  }
  let rows = legacyRows;
  if (rows.length !== variantIds.length && organizationId?.trim()) {
    const pancakeResult = await database.query<PancakeReconcileRow>(
      `SELECT v.pancake_variation_id AS variant_id,
              ARRAY_REMOVE(ARRAY[
                v.pancake_variation_id,
                NULLIF(v.sku, ''),
                NULLIF(v.barcode, ''),
                NULLIF(v.metadata->>'barcode', '')
              ], NULL) AS variant_aliases,
              lower(regexp_replace(COALESCE(p.name, v.name), '[^a-zA-Z0-9]+', '-', 'g')) || '-' || left(lower(regexp_replace(v.pancake_product_id, '[^a-zA-Z0-9]+', '-', 'g')), 32) AS product_handle,
              COALESCE(p.name, v.name) AS product_title,
              COALESCE(NULLIF((p.images->0->>'url'), ''), NULLIF((p.metadata->>'thumbnail'), '')) AS product_thumbnail,
              COALESCE(v.sku, v.metadata->>'barcode') AS variant_sku, p.metadata AS product_metadata,
              v.currency_code, v.price_major AS unit_price,
              GREATEST(COALESCE(v.remain_quantity, 0) - COALESCE(checkout_holds.reserved_quantity, 0), 0) AS available_quantity,
              -- POS inventory is authoritative for this source-backed path.
              -- Never silently turn an out-of-stock POS variation into a
              -- Storefront backorder unless a reviewed backorder contract is
              -- explicitly introduced.
              FALSE AS allow_backorder,
              TRUE AS price_is_major
         FROM public.pancake_catalog_variation_projection v
         LEFT JOIN public.pancake_catalog_read_projection p
           ON p.organization_id=v.organization_id AND p.shop_id=v.shop_id AND p.pancake_product_id=v.pancake_product_id
         LEFT JOIN LATERAL (
           SELECT COALESCE(SUM(h.quantity), 0) AS reserved_quantity
           FROM public.checkout_inventory_holds h
           WHERE h.organization_id=v.organization_id
             AND h.variant_id=v.pancake_variation_id
             AND h.status='active'
             AND h.expires_at > now()
         ) checkout_holds ON true
        WHERE v.organization_id=$1 AND v.available=true AND v.purchase_mapping='mapped'
          AND (
            v.pancake_variation_id=ANY($2::text[])
            OR NULLIF(v.sku, '')=ANY($2::text[])
            OR NULLIF(v.barcode, '')=ANY($2::text[])
            OR NULLIF(v.metadata->>'barcode', '')=ANY($2::text[])
          )`,
      [organizationId.trim(), variantIds],
    );
    if (pancakeResult.rows.length) rows = [...rows, ...pancakeResult.rows];
  }
  const rowsByVariant = new Map<string, ReconcileRow>();
  for (const row of rows) {
    for (const alias of [row.variant_id, ...(row.variant_aliases ?? [])]) {
      if (alias && !rowsByVariant.has(alias)) rowsByVariant.set(alias, row);
    }
  }
  const reconciled = lines.map((line) => {
    const row = rowsByVariant.get(line.variantId);
    if (!row || row.unit_price === null || !Number.isFinite(Number(row.unit_price))) return { variantId: line.variantId, status: "error" as const };
    const currencyCode = normalizeCurrencyCode(row.currency_code);
    const availableQuantity = Math.max(0, Math.floor(Number(row.available_quantity)));
    const overLimit = !row.allow_backorder && line.quantity > availableQuantity;
    const thumbnail = normalizeCatalogMediaUrl(row.product_thumbnail);
    const includedItems = metadataIncludedItems(row.product_metadata);
    return {
      variantId: line.variantId,
      quantity: line.quantity,
      slug: row.product_handle,
      name: row.product_title,
      sku: row.variant_sku ?? line.variantId.slice(-8),
      type: metadataString(row.product_metadata, "type"),
      finish: metadataString(row.product_metadata, "finish"),
      price: "price_is_major" in row && row.price_is_major
        ? Number(row.unit_price)
        : majorFromMinor(Number(row.unit_price), row.currency_code ?? "php"),
      currencyCode,
      ...(thumbnail ? { thumbnail } : {}),
      ...(includedItems.length ? { includedItems } : {}),
      availableQuantity,
      status: overLimit ? ("over_limit" as const) : ("current" as const),
    };
  });
  if (reconciled.some((line) => line.status === "error")) return json(503, { error: "Catalog reconciliation is temporarily unavailable", lines: reconciled.map(({ variantId, status }) => ({ variantId, status })) });
  const successful = reconciled.filter((line): line is Exclude<(typeof reconciled)[number], { status: "error" }> => line.status !== "error");
  const currency = successful[0]?.currencyCode ?? "PHP";
  const cartTotal = successful.reduce((total, line) => total + line.price * line.quantity, 0);
  return json(200, { ok: true, reconciledAt: new Date().toISOString(), lines: successful, currency, cartTotal: Math.round(cartTotal * 1_000_000) / 1_000_000 });
}
