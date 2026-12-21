import type { WorkerDatabaseClient } from "./database.ts";

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=300",
      "Content-Type": "application/json",
    },
  });
}

export async function handleCmsExperimentsPublicRequest(
  request: Request,
  database: WorkerDatabaseClient,
  organizationId: string | undefined,
): Promise<Response> {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const tenant = organizationId?.trim();
  if (!tenant) return json({ error: "organization_not_configured" }, 503);
  const result = await database.query<Record<string, unknown>>(
    `SELECT experiment_key, name, variants, active, starts_at, ends_at,
            traffic_cap_pct, target_page_slug, target_component_key
       FROM public.cms_ab_experiments
      WHERE organization_id=$1 AND active=true
        AND (starts_at IS NULL OR starts_at <= now())
        AND (ends_at IS NULL OR ends_at >= now())
      ORDER BY experiment_key ASC LIMIT 100`,
    [tenant],
  );
  return json({ experiments: result.rows.map((row) => ({
    experiment_key: String(row.experiment_key ?? ""),
    name: String(row.name ?? ""),
    variants: Array.isArray(row.variants) ? row.variants : [],
    active: true,
    starts_at: row.starts_at == null ? null : String(row.starts_at),
    ends_at: row.ends_at == null ? null : String(row.ends_at),
    traffic_cap_pct: row.traffic_cap_pct == null ? null : Number(row.traffic_cap_pct),
    target_page_slug: row.target_page_slug == null ? null : String(row.target_page_slug),
    target_component_key: row.target_component_key == null ? null : String(row.target_component_key),
  })) });
}
