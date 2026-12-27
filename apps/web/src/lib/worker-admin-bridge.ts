import { createHmac } from "node:crypto";
import { getAdminSession, type Session } from "./auth";
import { resolveStaffOrganization } from "./staff-organization";
import { tryCreateSupabaseClient } from "@universal-music-store/platform-data";
import { workerApiBaseUrl } from "./worker-api-url";
function encodeTokenPart(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

async function fetchWorkerResponse(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const upstream = await fetch(input, init);
  const headers = new Headers(upstream.headers);
  // Undici transparently decompresses fetch bodies but may retain the upstream
  // encoding/length metadata; forwarding it makes browsers decompress JSON twice.
  headers.delete("content-encoding");
  headers.delete("content-length");
  headers.delete("transfer-encoding");
  const body = [204, 205, 304].includes(upstream.status) ? null : upstream.body;
  return new Response(body, { status: upstream.status, statusText: upstream.statusText, headers });
}

type WorkerAdminContext = {
  base: string;
  token: string;
};

type WorkerAdminContextResult =
  | { kind: "ready"; context: WorkerAdminContext }
  | { kind: "unauthorized"; response: Response }
  | { kind: "unavailable" };

/**
 * The Worker cannot safely accept a browser Supabase access token as an admin
 * token: staff role, permission, and tenant scope are server-side projections.
 * Mint a short-lived internal token after resolving those claims from the
 * authenticated server session and membership ledger.
 */
export async function createInternalWorkerAdminToken(session: Session): Promise<string | null> {
  // Admin routes in the Worker verify CMS_ADMIN_JWT_SECRET. JWT_SECRET is the
  // customer/order token and must not be used to mint an admin credential.
  const secret = process.env.CMS_ADMIN_JWT_SECRET?.trim();
  if (!secret) return null;

  const email = session.user.email?.trim().toLowerCase();
  const userId = session.user.id?.trim();
  if (!email || !userId) return null;

  const supabase = tryCreateSupabaseClient();
  const localAdminBypass =
    process.env.NODE_ENV !== "production" &&
    process.env.UVS_E2E_LOCAL === "1" &&
    process.env.UVS_E2E_REAL_SESSION !== "1";
  const organization = supabase
    ? await resolveStaffOrganization(supabase, email)
    : null;
  // Local QA uses a synthetic admin identity. Keep the bridge usable when the
  // preview database has not yet been seeded with the legacy membership row;
  // production and real Supabase sessions must always resolve through the
  // membership ledger above.
  const effectiveOrganization =
    organization ??
    (localAdminBypass && email === "local-admin@example.com"
      ? { id: "uvs-preview", role: "admin" as const }
      : null);
  if (!effectiveOrganization) return null;

  const header = encodeTokenPart({ alg: "HS256", typ: "JWT" });
  const payload = encodeTokenPart({
    sub: userId,
    email,
    role: session.user.role ?? effectiveOrganization.role,
    permissions: session.user.permissions ?? [],
    organization_id: effectiveOrganization.id,
    iss: "uvs.internal",
    aud: "uvs-worker",
    exp: Math.floor(Date.now() / 1000) + 300,
  });
  const signingInput = `${header}.${payload}`;
  const signature = createHmac("sha256", secret).update(signingInput).digest("base64url");
  return `${signingInput}.${signature}`;
}

async function resolveWorkerAdminContext(): Promise<WorkerAdminContextResult> {
  const base = workerApiBaseUrl();
  if (!base) return { kind: "unavailable" };

  const session = await getAdminSession();
  if (!session) {
    return {
      kind: "unauthorized",
      response: Response.json(
        { error: "unauthorized" },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      ),
    };
  }

  const token = await createInternalWorkerAdminToken(session);
  if (!token) return { kind: "unavailable" };
  return { kind: "ready", context: { base, token } };
}

async function workerAdminRequest(path: string, signal?: AbortSignal): Promise<Response | null> {
  const resolved = await resolveWorkerAdminContext();
  if (resolved.kind === "unavailable") return null;
  if (resolved.kind === "unauthorized") return resolved.response;
  const requestSignal = signal ?? AbortSignal.timeout(10_000);
  try {
    return await fetchWorkerResponse(`${resolved.context.base}${path}`, {
      headers: { Authorization: `Bearer ${resolved.context.token}`, Accept: "application/json" },
      cache: "no-store",
      signal: requestSignal,
    });
  } catch {
    return null;
  }
}

async function workerAdminMutation(
  path: string,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  body: Record<string, unknown>,
  idempotencyKey: string,
  extraHeaders?: Record<string, string>,
): Promise<Response | null> {
  const resolved = await resolveWorkerAdminContext();
  if (resolved.kind === "unavailable") return null;
  if (resolved.kind === "unauthorized") return resolved.response;
  try {
    return await fetchWorkerResponse(`${resolved.context.base}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${resolved.context.token}`,
        Accept: "application/json",
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
        ...extraHeaders,
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return null;
  }
}

async function workerAdminCsvMutation(path: string, body: string, idempotencyKey: string): Promise<Response | null> {
  const resolved = await resolveWorkerAdminContext();
  if (resolved.kind === "unavailable") return null;
  if (resolved.kind === "unauthorized") return resolved.response;
  try {
    return await fetchWorkerResponse(`${resolved.context.base}${path}`, { method: "POST", headers: { Authorization: `Bearer ${resolved.context.token}`, Accept: "application/json", "Content-Type": "text/csv", "Idempotency-Key": idempotencyKey }, body, cache: "no-store" });
  } catch {
    return null;
  }
}

export async function fetchWorkerStorefrontHomeForAdmin(): Promise<Response | null> { return workerAdminRequest("/api/admin/storefront-home"); }
export async function mutateWorkerStorefrontHomeForAdmin(body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation("/api/admin/storefront-home", "PUT", body, idempotencyKey); }
export async function fetchWorkerWorkflowEntitiesForAdmin(query = ""): Promise<Response | null> { return workerAdminRequest(`/api/admin/workflow/entities${query}`); }
export async function fetchWorkerSegmentsForAdmin(query = ""): Promise<Response | null> { return workerAdminRequest(`/api/admin/segments${query}`); }
export async function mutateWorkerWorkflowTransitionForAdmin(body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation("/api/admin/workflow/transition", "POST", body, idempotencyKey); }

export async function fetchWorkerCmsPagesForAdmin(query: { locale?: string; slug?: string } = {}): Promise<Response | null> {
  const params = new URLSearchParams();
  if (query.locale) params.set("locale", query.locale);
  if (query.slug) params.set("slug", query.slug);
  return workerAdminRequest(`/api/admin/cms/pages${params.toString() ? `?${params}` : ""}`);
}

export async function fetchWorkerCmsNavigationForAdmin(): Promise<Response | null> {
  return workerAdminRequest("/api/admin/cms/navigation");
}

export async function saveWorkerCmsNavigationForAdmin(body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> {
  return workerAdminMutation("/api/admin/cms/navigation", "PUT", body, idempotencyKey);
}

export async function publishWorkerCmsNavigationForAdmin(idempotencyKey: string): Promise<Response | null> {
  return workerAdminMutation("/api/admin/cms/navigation/publish", "POST", {}, idempotencyKey);
}

export async function fetchWorkerCmsAnnouncementsForAdmin(): Promise<Response | null> {
  return workerAdminRequest("/api/admin/cms/announcement");
}

export async function saveWorkerCmsAnnouncementForAdmin(body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> {
  return workerAdminMutation("/api/admin/cms/announcement", "PUT", body, idempotencyKey);
}

export async function deleteWorkerCmsAnnouncementForAdmin(id: string, locale: string, idempotencyKey: string): Promise<Response | null> {
  return workerAdminMutation(`/api/admin/cms/announcement?id=${encodeURIComponent(id)}&locale=${encodeURIComponent(locale)}`, "DELETE", {}, idempotencyKey);
}

export async function fetchWorkerCmsBlogsForAdmin(): Promise<Response | null> {
  return workerAdminRequest("/api/admin/cms/blog");
}

export async function fetchWorkerCmsBlogExportForAdmin(query = ""): Promise<Response | null> {
  return workerAdminRequest(`/api/admin/cms/blog/export${query ? `?${query}` : ""}`);
}

export async function fetchWorkerCmsFormSubmissionsExportForAdmin(query = ""): Promise<Response | null> {
  return workerAdminRequest(`/api/admin/cms/forms/submissions/export${query ? `?${query}` : ""}`);
}

export async function fetchWorkerCmsFormSubmissionsForAdmin(query = ""): Promise<Response | null> { return workerAdminRequest(`/api/admin/cms/forms/submissions${query ? `?${query}` : ""}`); }
export async function updateWorkerCmsFormSubmissionForAdmin(id: string, body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation(`/api/admin/cms/forms/submissions/${encodeURIComponent(id)}`, "PATCH", body, idempotencyKey); }

export async function fetchWorkerCmsBlockPresetsForAdmin(query = ""): Promise<Response | null> { return workerAdminRequest(`/api/admin/cms/block-presets${query ? `?${query}` : ""}`); }
export async function createWorkerCmsBlockPresetForAdmin(body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation("/api/admin/cms/block-presets", "POST", body, idempotencyKey); }
export async function deleteWorkerCmsBlockPresetForAdmin(id: string, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation(`/api/admin/cms/block-presets/${encodeURIComponent(id)}`, "DELETE", {}, idempotencyKey); }
export async function fetchWorkerCmsFormSettingsForAdmin(): Promise<Response | null> { return workerAdminRequest("/api/admin/cms/forms/settings"); }
export async function saveWorkerCmsFormSettingsForAdmin(body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation("/api/admin/cms/forms/settings", "PUT", body, idempotencyKey); }
export async function fetchWorkerCmsExperimentsForAdmin(query = ""): Promise<Response | null> { return workerAdminRequest(`/api/admin/cms/experiments${query ? `?${query}` : ""}`); }
export async function saveWorkerCmsExperimentForAdmin(body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation("/api/admin/cms/experiments", "POST", body, idempotencyKey); }
export async function updateWorkerCmsExperimentForAdmin(id: string, body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation(`/api/admin/cms/experiments/${encodeURIComponent(id)}`, "PUT", body, idempotencyKey); }
export async function fetchWorkerCmsComponentsForAdmin(): Promise<Response | null> { return workerAdminRequest("/api/admin/cms/components"); }
export async function fetchWorkerCmsComponentForAdmin(id: string): Promise<Response | null> { return workerAdminRequest(`/api/admin/cms/components/${encodeURIComponent(id)}`); }
export async function saveWorkerCmsComponentForAdmin(body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation("/api/admin/cms/components", "POST", body, idempotencyKey); }
export async function updateWorkerCmsComponentForAdmin(id: string, body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation(`/api/admin/cms/components/${encodeURIComponent(id)}`, "PATCH", body, idempotencyKey); }
export async function publishWorkerCmsComponentForAdmin(id: string, body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation(`/api/admin/cms/components/${encodeURIComponent(id)}`, "POST", body, idempotencyKey); }
export async function archiveWorkerCmsComponentForAdmin(id: string, version: number, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation(`/api/admin/cms/components/${encodeURIComponent(id)}?version=${encodeURIComponent(String(version))}`, "DELETE", {}, idempotencyKey); }
export async function fetchWorkerCmsRedirectsForAdmin(query = ""): Promise<Response | null> { return workerAdminRequest(`/api/admin/cms/redirects${query ? `?${query}` : ""}`); }
export async function saveWorkerCmsRedirectForAdmin(body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation("/api/admin/cms/redirects", "POST", body, idempotencyKey); }
export async function updateWorkerCmsRedirectForAdmin(id: string, body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation(`/api/admin/cms/redirects/${encodeURIComponent(id)}`, "PUT", body, idempotencyKey); }
export async function deleteWorkerCmsRedirectForAdmin(id: string, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation(`/api/admin/cms/redirects/${encodeURIComponent(id)}`, "DELETE", {}, idempotencyKey); }
export async function mutateWorkerCmsRedirectBulkForAdmin(body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation("/api/admin/cms/redirects/bulk", "PATCH", body, idempotencyKey); }
export async function importWorkerCmsRedirectsForAdmin(body: string, idempotencyKey: string): Promise<Response | null> { return workerAdminCsvMutation("/api/admin/cms/redirects/import", body, idempotencyKey); }
export async function exportWorkerCmsRedirectsForAdmin(): Promise<Response | null> { return workerAdminRequest("/api/admin/cms/redirects/export"); }
export async function resolveWorkerCmsRedirectForAdmin(query: string): Promise<Response | null> { return workerAdminRequest(`/api/admin/cms/redirects/resolve?${query}`); }

export async function fetchWorkerAdminReviewsForAdmin(query = ""): Promise<Response | null> {
  return workerAdminRequest(`/api/admin/reviews${query ? `?${query}` : ""}`);
}

export async function saveWorkerAdminReviewForAdmin(id: string, body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> {
  return workerAdminMutation(`/api/admin/reviews/${encodeURIComponent(id)}`, "PATCH", body, idempotencyKey);
}

export async function fetchWorkerAdminRolesForAdmin(): Promise<Response | null> {
  return workerAdminRequest("/api/admin/roles");
}

export async function fetchWorkerAdminIntegrationHealthForAdmin(): Promise<Response | null> {
  return workerAdminRequest("/api/admin/integration-health");
}

export async function saveWorkerAdminProfileForAdmin(body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> {
  return workerAdminMutation("/api/admin/profile", "PATCH", body, idempotencyKey);
}

export async function fetchWorkerStorefrontMetadataForAdmin(): Promise<Response | null> { return workerAdminRequest("/api/admin/storefront-public-metadata"); }
export async function saveWorkerStorefrontMetadataForAdmin(body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation("/api/admin/storefront-public-metadata", "PUT", body, idempotencyKey); }
export async function fetchWorkerRuntimeSettingsForAdmin(): Promise<Response | null> { return workerAdminRequest("/api/admin/runtime-settings"); }
export async function saveWorkerRuntimeSettingsForAdmin(body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation("/api/admin/runtime-settings", "PUT", body, idempotencyKey); }
export async function fetchWorkerEmployeesForAdmin(query = ""): Promise<Response | null> { return workerAdminRequest(`/api/admin/employees${query ? `?${query}` : ""}`); }
export async function fetchWorkerEmployeeForAdmin(employeeId: string): Promise<Response | null> { return workerAdminRequest(`/api/admin/employees/${encodeURIComponent(employeeId)}`); }
export async function mutateWorkerEmployeesForAdmin(path: string, method: "POST" | "PATCH" | "DELETE", body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation(path, method, body, idempotencyKey); }
export async function createWorkerAdminEmployeeForAdmin(body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> { return mutateWorkerEmployeesForAdmin("/api/admin/employees", "POST", body, idempotencyKey); }
export async function mutateWorkerEmployeePinForAdmin(path: string, method: "POST" | "PUT", body: Record<string, unknown>, idempotencyKey: string, stepUp: string | null): Promise<Response | null> { return workerAdminMutation(path, method, body, idempotencyKey, stepUp ? { "x-admin-step-up": stepUp } : undefined); }
export async function fetchWorkerCampaignsForAdmin(query = ""): Promise<Response | null> { return workerAdminRequest(`/api/admin/campaigns${query ? `?${query}` : ""}`); }
export async function mutateWorkerCampaignForAdmin(path: string, method: "POST" | "PATCH", body: Record<string, unknown>, idempotencyKey: string): Promise<Response | null> { return workerAdminMutation(path, method, body, idempotencyKey); }

export async function fetchWorkerCmsBlogDetailForAdmin(blogId: string): Promise<Response | null> {
  return workerAdminRequest(`/api/admin/cms/blog/${encodeURIComponent(blogId)}`);
}

export async function saveWorkerCmsBlogForAdmin(input: { blogId?: string; body: Record<string, unknown>; idempotencyKey: string }): Promise<Response | null> {
  return workerAdminMutation(input.blogId ? `/api/admin/cms/blog/${encodeURIComponent(input.blogId)}` : "/api/admin/cms/blog", input.blogId ? "PUT" : "POST", input.body, input.idempotencyKey);
}

export async function deleteWorkerCmsBlogForAdmin(blogId: string, idempotencyKey: string): Promise<Response | null> {
  return workerAdminMutation(`/api/admin/cms/blog/${encodeURIComponent(blogId)}`, "DELETE", {}, idempotencyKey);
}

export async function bulkDeleteWorkerCmsBlogsForAdmin(ids: string[], idempotencyKey: string): Promise<Response | null> {
  return workerAdminMutation("/api/admin/cms/blog/bulk", "POST", { ids }, idempotencyKey);
}

export async function fetchWorkerCmsPageDetailForAdmin(pageId: string): Promise<Response | null> {
  return workerAdminRequest(`/api/admin/cms/pages/${encodeURIComponent(pageId)}`);
}

export async function fetchWorkerCmsPageMutationsForAdmin(pageId: string): Promise<Response | null> {
  return workerAdminRequest(`/api/admin/cms/pages/${encodeURIComponent(pageId)}/mutations`);
}

export async function saveWorkerCmsPageForAdmin(input: {
  pageId?: string;
  body: Record<string, unknown>;
  idempotencyKey: string;
}): Promise<Response | null> {
  return workerAdminMutation(
    input.pageId ? `/api/admin/cms/pages/${encodeURIComponent(input.pageId)}` : "/api/admin/cms/pages",
    input.pageId ? "PUT" : "POST",
    input.body,
    input.idempotencyKey,
  );
}

export async function deleteWorkerCmsPageForAdmin(pageId: string, idempotencyKey: string): Promise<Response | null> {
  return workerAdminMutation(`/api/admin/cms/pages/${encodeURIComponent(pageId)}`, "DELETE", {}, idempotencyKey);
}
