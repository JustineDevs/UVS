#!/usr/bin/env node

import dotenv from "dotenv";
import process from "node:process";

dotenv.config({ path: ".env.local", override: false });

const PREVIEW_TENANT = "uvs-preview";
const PREVIEW_SHOP = "1943092442";
const SANDBOX_WORKER = "https://uvs-backend-preview-sandbox.pcg0255.workers.dev";
const FIXTURE_PREFIX = "UVS-SMOKE-FIXTURE-";

function fail(error, details = {}) {
  console.error(JSON.stringify({ ok: false, error, ...details }, null, 2));
  process.exitCode = 1;
}

function required(name) {
  const value = String(process.env[name] || "").trim();
  if (!value) throw new Error(`${name.toLowerCase()}_required`);
  return value;
}

function permit() {
  let value;
  try { value = JSON.parse(required("UVS_STRESS_SANDBOX_PERMIT")); } catch { throw new Error("sandbox_permit_invalid_json"); }
  if (
    value?.version !== 1 || value.organizationId !== PREVIEW_TENANT || value.shopId !== PREVIEW_SHOP ||
    value.paymentMode !== "sandbox" || value.logisticsMode !== "held" || value.fulfillmentEnabled !== false ||
    value.orderPrefix !== "UVS-TEST-" || value.maxOrders !== 1 || typeof value.expiresAt !== "string"
  ) throw new Error("sandbox_permit_scope_or_mode_invalid");
  const expiresAt = Date.parse(value.expiresAt);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now() || expiresAt > Date.now() + 24 * 60 * 60 * 1000) throw new Error("sandbox_permit_expired_or_too_long");
  return value;
}

function runtime() {
  if (process.env.APP_ENV !== "dev") throw new Error("canary_requires_dev");
  if (process.env.UVS_STRESS_PROFILE !== "sandbox-mutation") throw new Error("canary_requires_sandbox_mutation_profile");
  if (process.env.UVS_STRESS_ALLOW_EXTERNAL_MUTATION !== "1") throw new Error("canary_external_mutation_opt_in_required");
  if (process.env.DEFAULT_ORGANIZATION_ID !== PREVIEW_TENANT || process.env.PANCAKE_SHOP_ID !== PREVIEW_SHOP) throw new Error("canary_requires_preview_scope");
  if (process.env.UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED !== "1") throw new Error("canary_requires_logistics_boundary_verification");
  if (process.env.PANCAKE_ORDER_CREATION_ENABLED !== "true") throw new Error("canary_requires_order_creation_enabled_on_dedicated_sandbox_worker");
  const worker = String(process.env.UVS_STRESS_WORKER_ORIGIN || "").replace(/\/$/u, "");
  if (worker !== SANDBOX_WORKER) throw new Error("canary_requires_dedicated_sandbox_worker");
  return { worker, internalKey: required("INTERNAL_API_KEY"), permit: permit() };
}

async function requestJson(url, init = {}) {
  const response = await fetch(url, { ...init, headers: { accept: "application/json", "content-type": "application/json", ...(init.headers || {}) }, redirect: "error", signal: AbortSignal.timeout(30_000) });
  const body = await response.json().catch(() => null);
  return { response, body };
}

async function jsonRequest(url, init = {}, label) {
  const result = await requestJson(url, init);
  if (!result.response.ok) throw new Error(`${label}_http_${result.response.status}`);
  return result.body;
}

async function main() {
  const ctx = runtime();
  const readiness = await jsonRequest(`${ctx.worker}/readyz`, {}, "canary_worker_readiness");
  if (readiness?.status !== "ok" || readiness?.configuration !== "ready" || readiness?.catalog?.ready !== true) {
    throw new Error("canary_worker_not_ready");
  }
  const catalog = await jsonRequest(`${ctx.worker}/store/pancake/catalog?limit=1&q=${encodeURIComponent(FIXTURE_PREFIX)}`, {}, "canary_catalog");
  const product = Array.isArray(catalog?.products) ? catalog.products[0] : null;
  const variant = Array.isArray(product?.variants) ? product.variants[0] : null;
  if (!variant?.id) throw new Error("canary_fixture_variant_missing");
  if (Number(variant.inventory_quantity) < 1) throw new Error("canary_fixture_variant_out_of_stock");

  const address = {
    line1: "1 Sandbox Street",
    barangay: "Ermita",
    city: "Manila",
    province: "Metro Manila",
    postalCode: "1000",
    country: "PH",
    fullName: "UVS Sandbox Canary",
    phone: "09171234567",
  };
  const preview = await jsonRequest(`${ctx.worker}/store/checkout/preview`, {
    method: "POST",
    body: JSON.stringify({ lines: [{ variantId: String(variant.id), quantity: 1 }], shippingAddress: address }),
  }, "canary_checkout_preview");
  if (typeof preview?.quoteFingerprint !== "string" || !preview.quoteFingerprint) throw new Error("canary_quote_missing");

  const key = `canary-${Date.now()}-${crypto.randomUUID()}`;
  const orderPayload = {
    lines: [{ variantId: String(variant.id), quantity: 1 }],
    fullName: address.fullName,
    phone: address.phone,
    email: "uvs-sandbox-canary@example.invalid",
    quoteFingerprint: preview.quoteFingerprint,
    shippingAddress: address,
    paymentMethod: "gateway",
    gatewayMethod: "qrph",
    note: "UVS sandbox canary; do not fulfill",
  };
  const orderRequest = {
    method: "POST",
    headers: { "Idempotency-Key": key, "X-Internal-API-Key": ctx.internalKey },
    body: JSON.stringify(orderPayload),
  };
  const order = await jsonRequest(`${ctx.worker}/store/pancake/orders`, orderRequest, "canary_order_create");
  if (!order?.orderId || typeof order.checkoutUrl !== "string" || !order.checkoutUrl) throw new Error("canary_payment_checkout_missing");
  const replay = await jsonRequest(`${ctx.worker}/store/pancake/orders`, orderRequest, "canary_order_retry");
  if (replay?.orderId !== order.orderId || replay?.checkoutUrl !== order.checkoutUrl) {
    throw new Error("canary_idempotency_retry_created_different_order");
  }
  const changed = await requestJson(`${ctx.worker}/store/pancake/orders`, {
    ...orderRequest,
    body: JSON.stringify({ ...orderPayload, note: "UVS sandbox canary; changed payload must be rejected" }),
  });
  if (changed.response.status !== 409 || changed.body?.error !== "idempotency_key_reused") {
    throw new Error("canary_changed_payload_retry_was_not_rejected");
  }
  console.log(JSON.stringify({ ok: true, orderId: order.orderId, retry: "same_order_and_checkout", changedRetry: "409_idempotency_key_reused", payment: "sandbox_gateway_checkout_created", logistics: "held_no_external_fulfillment", organizationId: ctx.permit.organizationId, shopId: ctx.permit.shopId }, null, 2));
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
