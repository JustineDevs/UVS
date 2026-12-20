import { NextResponse } from "next/server";
import {
  listOpenPaymentAttempts,
  paymentAttemptMatchesCatalogMutation,
  updatePaymentAttemptByCorrelationId,
} from "@universal-music-store/platform-data";
import { revalidatePath, revalidateTag } from "next/cache";

import {
  buildCommerceInvalidationRevalidationPlan,
  buildCmsInvalidationRevalidationPlan,
  type CommerceInvalidationClassification,
} from "@/lib/commerce-invalidation-plan";
import { createStorefrontServiceSupabase } from "@/lib/storefront-supabase";
import { logCommerceObservabilityServer } from "@/lib/commerce-observability";
import { parseBoundedJson } from "@/lib/bounded-request-body";
import { mapWithConcurrency } from "@/lib/async-batching";
import { commerceInvalidationResponseSchema, internalCommerceInvalidationSchema } from "@/lib/admin-api-contracts";
import { resolveInternalInvalidationSecret } from "@/lib/internal-invalidation-secret";

export const dynamic = "force-dynamic";

type Body = {
  scope?: "commerce" | "cms";
  classification?: string;
  productHandles?: string[];
  productIds?: string[];
  variantIds?: string[];
  /** Webcake category handles (maps to Next cache tag `collection:{handle}`). */
  collectionHandles?: string[];
  actorEmail?: string | null;
  reason?: string;
};

function normalizeStrings(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.flatMap((value): string[] => {
    if (typeof value !== "string") return [];
    const trimmed = value.trim();
    return trimmed ? [trimmed] : [];
  }))].sort();
}

function rowMissingQuoteMetadata(row: {
  provider_payload?: Record<string, unknown> | null;
}): boolean {
  const payload =
    row.provider_payload && typeof row.provider_payload === "object"
      ? (row.provider_payload as Record<string, unknown>)
      : {};
  const quote =
    payload.quote && typeof payload.quote === "object"
      ? (payload.quote as Record<string, unknown>)
      : {};
  const variantIds = Array.isArray(quote.variant_ids) ? quote.variant_ids : [];
  const productIds = Array.isArray(quote.product_ids) ? quote.product_ids : [];
  return variantIds.length === 0 && productIds.length === 0;
}

export async function POST(req: Request) {
  /** Playwright sets `__PLAYWRIGHT_*` when repo dotenv clears `STOREFRONT_INTERNAL_INVALIDATION_SECRET`. */
  const configuredSecret = resolveInternalInvalidationSecret();
  const providedSecret = req.headers.get("x-internal-secret")?.trim();
  if (!configuredSecret || providedSecret !== configuredSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsedBody = await parseBoundedJson(req, 32 * 1024);
  if (parsedBody.tooLarge) return NextResponse.json({ error: "Request body is too large" }, { status: 413 });
  if (!parsedBody.valid) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  const payload = internalCommerceInvalidationSchema.safeParse(parsedBody.value);
  if (!payload.success) return NextResponse.json({ error: "Invalid invalidation payload" }, { status: 400 });
  const body = payload.data as Body;

  const scope = body.scope === "cms" ? "cms" : "commerce";
  const productHandles = normalizeStrings(body.productHandles);
  const productIds = normalizeStrings(body.productIds);
  const variantIds = normalizeStrings(body.variantIds);
  const collectionHandles = normalizeStrings(body.collectionHandles).map((h) =>
    h.toLowerCase(),
  );
  const classificationRaw = body.classification;
  const classification: CommerceInvalidationClassification =
    classificationRaw === "editorial_only" ||
    classificationRaw === "merchandising_only"
      ? classificationRaw
      : classificationRaw === "sellability_affecting"
        ? "sellability_affecting"
        : "checkout_affecting";
  const actorEmail = typeof body.actorEmail === "string" ? body.actorEmail.trim() : "";
  const staleReason =
    typeof body.reason === "string" && body.reason.trim()
      ? body.reason.trim()
      : "Your order changed after a catalog update. Review the updated total before continuing.";

  const plan = scope === "cms"
    ? buildCmsInvalidationRevalidationPlan()
    : buildCommerceInvalidationRevalidationPlan({
        productHandles,
        collectionHandlesLowercase: collectionHandles,
        classification,
      });
  const revalidatedTags = new Set(plan.tags);
  const revalidatedPaths = new Set(plan.paths);

  for (const tag of plan.tags) {
    revalidateTag(tag, "max");
  }
  for (const path of plan.paths) {
    revalidatePath(path);
  }

  const expiresOpenPaymentAttempts = scope === "commerce" &&
    (classification === "checkout_affecting" ||
      classification === "sellability_affecting") &&
    (variantIds.length > 0 || productIds.length > 0);

  let invalidatedAttempts = 0;
  if (expiresOpenPaymentAttempts) {
    const sb = createStorefrontServiceSupabase();
    if (sb) {
      const rows = await listOpenPaymentAttempts(sb, 200);
      const nowIso = new Date().toISOString();
      const invalidated = await mapWithConcurrency(rows, 8, async (row) => {
        const legacyRow = rowMissingQuoteMetadata(row);
        if (
          !legacyRow &&
          !paymentAttemptMatchesCatalogMutation(row, { variantIds, productIds })
        ) {
          return false;
        }
        await updatePaymentAttemptByCorrelationId(sb, row.correlation_id, {
          status: "expired",
          checkout_state: "needs_review",
          stale_reason: staleReason,
          invalidated_at: nowIso,
          invalidated_by: actorEmail || "admin_catalog_invalidation",
          last_error: staleReason,
        });
        return true;
      });
      invalidatedAttempts = invalidated.filter(Boolean).length;
    }
  }

  logCommerceObservabilityServer("storefront_revalidation_triggered", {
    classification,
    productIds,
    variantIds,
    collectionHandles,
    revalidatedTags: [...revalidatedTags],
    revalidatedPaths: [...revalidatedPaths],
    invalidatedAttempts,
    actorEmail: actorEmail || null,
  });

  return NextResponse.json(commerceInvalidationResponseSchema.parse({
    ok: true,
    scope,
    classification,
    revalidatedTags: [...revalidatedTags],
    revalidatedPaths: [...revalidatedPaths],
    invalidatedAttempts,
  }));
}
