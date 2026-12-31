import type { WorkerDatabaseClient } from "./database.ts";
import { handleAnnouncementRequest } from "./announcement.ts";
import { handleCmsExperimentsPublicRequest } from "./cms-experiments-public.ts";
import { handleNavigationRequest } from "./navigation.ts";
import { getPublishedCmsPage } from "./cms.ts";

type JsonRecord = Record<string, unknown>;

function json(
  body: JsonRecord,
  cacheControl = "public, max-age=30, s-maxage=60, stale-while-revalidate=300",
): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": cacheControl },
  });
}

function record(value: unknown): value is JsonRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function payload(value: unknown): JsonRecord {
  return record(value) ? value : {};
}

export async function handleStorefrontMetadataRequest(
  request: Request,
  database: WorkerDatabaseClient,
): Promise<Response> {
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "method_not_allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json", Allow: "GET" },
    });
  }
  const result = await database.query<{ payload: unknown }>(
    "SELECT payload FROM public.storefront_public_metadata WHERE id = $1 LIMIT 1",
    ["default"],
  );
  return json({ metadata: payload(result.rows[0]?.payload) });
}

async function responsePayload(response: Response): Promise<Record<string, unknown> | null> {
  if (!response.ok) return null;
  const value = await response.json().catch(() => null);
  return record(value) ? value : null;
}

/**
 * Return the non-transactional data used by the shared storefront chrome in
 * one cacheable request. The individual handlers remain the source of truth;
 * this only removes four network round trips from each public page render.
 */
export async function handleStorefrontChromeRequest(
  request: Request,
  database: WorkerDatabaseClient,
  organizationId: string | undefined,
): Promise<Response> {
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "method_not_allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json", Allow: "GET" },
    });
  }
  const tenant = organizationId?.trim();
  if (!tenant) {
    return new Response(JSON.stringify({ error: "organization_not_configured" }), {
      status: 503,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  const locale = new URL(request.url).searchParams.get("locale")?.trim() || "en";
  if (locale.length > 32) {
    return new Response(JSON.stringify({ error: "invalid_locale" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  let navigation: Response;
  let announcements: Response;
  let experiments: Response;
  let metadata: Response;
  try {
    [navigation, announcements, experiments, metadata] = await Promise.all([
      handleNavigationRequest(new Request("https://worker.internal/store/navigation"), database, tenant),
      handleAnnouncementRequest(new Request(`https://worker.internal/store/announcements?locale=${encodeURIComponent(locale)}`), database, tenant),
      handleCmsExperimentsPublicRequest(new Request("https://worker.internal/store/experiments"), database, tenant),
      handleStorefrontMetadataRequest(new Request("https://worker.internal/storefront/public-metadata"), database),
    ]);
  } catch {
    return new Response(JSON.stringify({ error: "storefront_chrome_unavailable" }), {
      status: 503,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  const [navigationBody, announcementsBody, experimentsBody, metadataBody] = await Promise.all([
    responsePayload(navigation),
    responsePayload(announcements),
    responsePayload(experiments),
    responsePayload(metadata),
  ]);

  // Do not turn a failed projection read into an apparently healthy empty
  // storefront. Empty navigation/announcements/experiments/metadata are
  // valid published states; an upstream non-2xx response is an outage and
  // must remain observable to the caller.
  if (!navigationBody || !announcementsBody || !experimentsBody || !metadataBody) {
    return new Response(JSON.stringify({ error: "storefront_chrome_unavailable" }), {
      status: 503,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }

  return json({
    navigation: navigationBody.navigation ?? null,
    announcements: announcementsBody.announcements ?? [],
    experiments: experimentsBody.experiments ?? [],
    metadata: metadataBody.metadata ?? {},
  });
}

/** Published CMS home content is authoritative; the legacy row is a read fallback. */
export async function handleStorefrontHomeRequest(
  request: Request,
  database: WorkerDatabaseClient,
  organizationId: string | undefined,
): Promise<Response> {
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "method_not_allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json", Allow: "GET" },
    });
  }
  const tenant = organizationId?.trim();
  if (!tenant) {
    return new Response(JSON.stringify({ error: "organization_not_configured" }), {
      status: 503,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  const page = await getPublishedCmsPage(database, "home", "en", tenant);
  if (page && Array.isArray(page.tree) && page.tree.length > 0) {
    return json({ page });
  }
  const legacy = await database.query<{ payload: unknown }>(
    "SELECT payload FROM public.storefront_home_content WHERE id = $1 AND organization_id = $2 LIMIT 1",
    ["default", tenant],
  );
  return json({ home: payload(legacy.rows[0]?.payload) });
}
