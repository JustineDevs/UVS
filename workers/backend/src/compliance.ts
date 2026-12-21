import {
  withWorkerDatabase,
  withWorkerTransaction,
  type WorkerDatabaseClient,
  type WorkerDatabaseEnv,
} from "./database.ts";
import { hasValidInternalApiKey } from "./internal-api-auth.ts";

export type ComplianceEnv = WorkerDatabaseEnv & {
  INTERNAL_API_KEY?: string;
  DATA_RETENTION_DAYS?: string;
  DEFAULT_ORGANIZATION_ID?: string;
  /** Test-only seam; runtime bindings always use createWorkerDatabaseClient. */
  databaseFactory?: (role: "app") => WorkerDatabaseClient;
};

async function configuredRetentionDays(env: ComplianceEnv): Promise<number> {
  const fallback = Number.parseInt(env.DATA_RETENTION_DAYS ?? "730", 10);
  const organizationId = env.DEFAULT_ORGANIZATION_ID?.trim();
  if (!organizationId) return Number.isInteger(fallback) && fallback > 0 ? fallback : 730;
  try {
    return await withComplianceDatabase(env, "app", async (database) => {
      const result = await database.query<{ payload?: { retentionDays?: unknown } }>(
        `SELECT payload FROM public.platform_runtime_settings WHERE organization_id = $1 LIMIT 1`,
        [organizationId],
      );
      const value = result.rows[0]?.payload?.retentionDays;
      return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 3650 ? value : fallback;
    });
  } catch {
    return Number.isInteger(fallback) && fallback > 0 ? fallback : 730;
  }
}

type QueryRow = Record<string, unknown>;

const COMPLIANCE_EXPORT_LIMITS = {
  appRows: 500,
  deliveryRows: 500,
  orders: 500,
  orderItems: 5_000,
  addresses: 100,
  payments: 1_000,
} as const;

async function withComplianceDatabase<T>(
  env: ComplianceEnv,
  role: "app",
  operation: (database: WorkerDatabaseClient) => Promise<T>,
): Promise<T> {
  if (!env.databaseFactory) return withWorkerDatabase(env, operation, role);
  const database = env.databaseFactory(role);
  try {
    return await operation(database);
  } finally {
    await database.end();
  }
}

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function authorized(request: Request, env: ComplianceEnv): boolean {
  return hasValidInternalApiKey(request, env.INTERNAL_API_KEY);
}

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 320 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)
    ? email
    : null;
}

async function readEmail(request: Request): Promise<string | null> {
  try {
    const raw = await request.text();
    if (raw.length > 16_384) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return normalizeEmail((parsed as Record<string, unknown>).email);
  } catch {
    return null;
  }
}

function queryEmail(request: Request): string | null {
  return normalizeEmail(new URL(request.url).searchParams.get("email"));
}

async function appExport(
  database: WorkerDatabaseClient,
  email: string,
): Promise<{ subject: QueryRow | null; data: Record<string, unknown[]> }> {
  const user = await database.query<QueryRow>(
    `SELECT row_to_json(u) AS value FROM public.users u WHERE lower(u.email) = $1 LIMIT 1`,
    [email],
  );
  const profile = await database.query<QueryRow>(
    `SELECT row_to_json(p) AS value FROM public.storefront_customer_profiles p WHERE lower(p.email) = $1 LIMIT 1`,
    [email],
  );
  const loyalty = await database.query<QueryRow>(
    `SELECT row_to_json(l) AS value FROM public.loyalty_accounts l WHERE lower(l.customer_email) = $1 LIMIT ${COMPLIANCE_EXPORT_LIMITS.appRows}`,
    [email],
  );
  const [marketing, newsletter, backInStock, delivery] = await Promise.all([
    database.query<QueryRow>(
      `SELECT row_to_json(m) AS value FROM public.marketing_preferences m WHERE lower(m.email) = $1 LIMIT ${COMPLIANCE_EXPORT_LIMITS.appRows}`,
      [email],
    ),
    database.query<QueryRow>(
      `SELECT row_to_json(n) AS value FROM public.newsletter_confirmations n WHERE lower(n.email) = $1 LIMIT ${COMPLIANCE_EXPORT_LIMITS.appRows}`,
      [email],
    ),
    database.query<QueryRow>(
      `SELECT row_to_json(b) AS value FROM public.back_in_stock_notifications b WHERE lower(b.email) = $1 LIMIT ${COMPLIANCE_EXPORT_LIMITS.appRows}`,
      [email],
    ),
    database.query<QueryRow>(
      `SELECT row_to_json(d) AS value FROM public.public_delivery_attempts d WHERE lower(d.recipient) = $1 LIMIT ${COMPLIANCE_EXPORT_LIMITS.deliveryRows}`,
      [email],
    ),
  ]);
  const orders = await database.query<QueryRow>(
    `SELECT row_to_json(o) AS value
       FROM public.pancake_order_read_projection o
      WHERE lower(o.customer_email) = $1
      ORDER BY o.created_at DESC
      LIMIT ${COMPLIANCE_EXPORT_LIMITS.orders}`,
    [email],
  );
  const addresses = await database.query<QueryRow>(
    `SELECT jsonb_array_elements(
       CASE WHEN jsonb_typeof(p.shipping_addresses) = 'array'
         THEN p.shipping_addresses
         ELSE '[]'::jsonb
       END
     ) AS value
       FROM public.storefront_customer_profiles p
      WHERE lower(p.email) = $1
      LIMIT ${COMPLIANCE_EXPORT_LIMITS.addresses}`,
    [email],
  );
  const payments = await database.query<QueryRow>(
    `SELECT row_to_json(pa) AS value
       FROM public.payment_attempts pa
       JOIN public.pancake_order_read_projection o
         ON pa.order_id = o.external_order_id OR pa.order_id = o.id::text
      WHERE lower(o.customer_email) = $1
      ORDER BY pa.created_at DESC
      LIMIT ${COMPLIANCE_EXPORT_LIMITS.payments}`,
    [email],
  );
  const orderRows = orders.rows.map((row) => row.value);
  const orderItems = orderRows.flatMap((order) => {
    if (!order || typeof order !== "object" || Array.isArray(order)) return [];
    const items = (order as QueryRow).items;
    return Array.isArray(items) ? items : [];
  });
  const subject = (user.rows[0]?.value ?? profile.rows[0]?.value ?? null) as QueryRow | null;
  return {
    subject,
    data: {
      users: user.rows.map((row) => row.value),
      storefront_customer_profiles: profile.rows.map((row) => row.value),
      loyalty_accounts: loyalty.rows.map((row) => row.value),
      marketing_preferences: marketing.rows.map((row) => row.value),
      newsletter_confirmations: newsletter.rows.map((row) => row.value),
      back_in_stock_notifications: backInStock.rows.map((row) => row.value),
      public_delivery_attempts: delivery.rows.map((row) => row.value),
      orders: orderRows,
      order_items: orderItems.slice(0, COMPLIANCE_EXPORT_LIMITS.orderItems),
      addresses: addresses.rows.map((row) => row.value).slice(0, COMPLIANCE_EXPORT_LIMITS.addresses),
      payments: payments.rows.map((row) => row.value),
    },
  };
}


async function writeComplianceRequest(
  database: WorkerDatabaseClient,
  type: "dsar_export" | "anonymization" | "retention",
  email: string,
  metadata: Record<string, unknown>,
): Promise<void> {
  await database.query(
    `INSERT INTO public.compliance_requests (type, requestor_email, status, metadata) VALUES ($1, $2, 'completed', $3::jsonb)`,
    [type, email, JSON.stringify(metadata)],
  );
}

async function eraseAppData(database: WorkerDatabaseClient, email: string): Promise<string[]> {
  return withWorkerTransaction(database, async (tx) => {
    const deleted: string[] = [];
    for (const table of ["marketing_preferences", "newsletter_confirmations", "back_in_stock_notifications"]) {
      await tx.query(`DELETE FROM public.${table} WHERE lower(email) = $1`, [email]);
      deleted.push(table);
    }
    await tx.query(`DELETE FROM public.public_delivery_attempts WHERE lower(recipient) = $1`, [email]);
    deleted.push("public_delivery_attempts");
    await tx.query(`DELETE FROM public.loyalty_accounts WHERE lower(customer_email) = $1`, [email]);
    deleted.push("loyalty_accounts");
    await tx.query(
      `UPDATE public.payment_attempts pa
          SET provider_payload = '{}'::jsonb,
              last_error = NULL,
              updated_at = now()
        WHERE pa.order_id IN (
          SELECT o.external_order_id
            FROM public.pancake_order_read_projection o
           WHERE lower(o.customer_email) = $1
        )`,
      [email],
    );
    deleted.push("payment_attempts:anonymized");
    await tx.query(
      `UPDATE public.pancake_order_read_projection
          SET customer_email = 'ANONYMIZED',
              customer_name = 'ANONYMIZED',
              customer_phone = '',
              shipping_address = '{}'::jsonb,
              raw_payload = '{}'::jsonb,
              updated_at = now()
        WHERE lower(customer_email) = $1`,
      [email],
    );
    deleted.push("pancake_order_read_projection:anonymized");
    await tx.query(`DELETE FROM public.storefront_customer_profiles WHERE lower(email) = $1`, [email]);
    deleted.push("storefront_customer_profiles");
    await tx.query(`DELETE FROM public.users WHERE lower(email) = $1`, [email]);
    deleted.push("users");
    return deleted;
  });
}


async function retention(database: WorkerDatabaseClient, days: number): Promise<Record<string, number>> {
  const cutoff = new Date(Date.now() - days * 86_400_000).toISOString();
  return withWorkerTransaction(database, async (tx) => {
    const profile = await tx.query(
      `UPDATE public.storefront_customer_profiles SET phone = 'ANONYMIZED' WHERE updated_at < $1 AND phone IS DISTINCT FROM 'ANONYMIZED'`,
      [cutoff],
    );
    const loyalty = await tx.query(
      `UPDATE public.loyalty_accounts SET customer_email = 'ANONYMIZED' WHERE updated_at < $1 AND points_balance = 0 AND customer_email IS DISTINCT FROM 'ANONYMIZED'`,
      [cutoff],
    );
    const orders = await tx.query(
      `UPDATE public.pancake_order_read_projection
          SET customer_phone = '',
              shipping_address = '{}'::jsonb,
              updated_at = now()
        WHERE updated_at < $1
          AND (customer_phone IS DISTINCT FROM '' OR shipping_address <> '{}'::jsonb)`,
      [cutoff],
    );
    const newsletter = await tx.query(
      `DELETE FROM public.newsletter_confirmations WHERE created_at < $1`,
      [new Date(Date.now() - 30 * 86_400_000).toISOString()],
    );
    const backInStock = await tx.query(
      `DELETE FROM public.back_in_stock_notifications WHERE created_at < $1`,
      [new Date(Date.now() - 365 * 86_400_000).toISOString()],
    );
    const delivery = await tx.query(
      `DELETE FROM public.public_delivery_attempts WHERE created_at < $1`,
      [new Date(Date.now() - 730 * 86_400_000).toISOString()],
    );
    return {
      addressesUpdated: (profile.rowCount ?? 0) + (loyalty.rowCount ?? 0) + (orders.rowCount ?? 0),
      newsletterConfirmations: newsletter.rowCount ?? 0,
      backInStockNotifications: backInStock.rowCount ?? 0,
      deliveryAttempts: delivery.rowCount ?? 0,
    };
  });
}

const appExportForEmail = (email: string) => (database: WorkerDatabaseClient) => appExport(database, email);
const eraseAppDataForEmail = (email: string) => (database: WorkerDatabaseClient) => eraseAppData(database, email);

export async function handleComplianceRequest(
  request: Request,
  env: ComplianceEnv,
): Promise<Response> {
  if (!authorized(request, env)) return json({ error: "unauthorized" }, 401);
  const path = new URL(request.url).pathname;
  if (request.method === "GET" && path === "/compliance/export") {
    const email = queryEmail(request);
    if (!email) return json({ error: "valid_email_required", code: "MISSING_EMAIL" }, 400);
    const app = await withComplianceDatabase(env, "app", appExportForEmail(email));
    if (!app.subject) return json({ error: "subject_not_found", code: "NOT_FOUND" }, 404);
    await withComplianceDatabase(env, "app", (database) => writeComplianceRequest(database, "dsar_export", email, {}));
    return json({
      email,
      exportedAt: new Date().toISOString(),
      app: app.data,
      limits: COMPLIANCE_EXPORT_LIMITS,
    });
  }
  if (request.method === "POST" && path === "/compliance/erasure") {
    const email = await readEmail(request);
    if (!email) return json({ error: "valid_email_required", code: "MISSING_EMAIL" }, 400);
    const deletedApp = await withComplianceDatabase(env, "app", eraseAppDataForEmail(email));
    await withComplianceDatabase(env, "app", (database) => writeComplianceRequest(database, "anonymization", email, {}));
    return json({ ok: true, email, app: { deleted: deletedApp } });
  }
  if (request.method === "POST" && path === "/compliance/retention/anonymize-addresses") {
    let body: unknown = {};
    try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
    const rawDays = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>).days : undefined;
    const configured = await configuredRetentionDays(env);
    const days = typeof rawDays === "number" ? rawDays : Number.parseInt(String(rawDays ?? configured), 10);
    if (!Number.isInteger(days) || days < 1 || days > 3650) return json({ error: "invalid_retention_days" }, 400);
    const result = await withComplianceDatabase(env, "app", (database) => retention(database, days));
    await withComplianceDatabase(env, "app", (database) => writeComplianceRequest(database, "retention", "system", { days, ...result }));
    return json({ ...result, cutoff: new Date(Date.now() - days * 86_400_000).toISOString(), days });
  }
  return json({ error: "not_found" }, 404);
}
