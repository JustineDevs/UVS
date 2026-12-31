"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import useSWR from "swr";
import { Button } from "@/components/ui/button";
import { resolvePancakeBindingLookup } from "./pancake-binding-status";

type Shop = { id: number; name: string; pages: Array<{ id: string; name: string; platform: string | null; autoCreateOrder: boolean | null }> };
type Response = { configured: boolean; data: unknown; message?: string };
type Binding = {
  shopId: string;
  currency: string;
  enabled: boolean;
  reconcileStatus: "idle" | "running" | "completed" | "failed";
  reconcileCompletedAt: string | null;
  lastFetchedCount: number;
  lastAppliedCount: number;
  lastError: string | null;
  updatedAt: string | null;
};
type BindingResponse = { ok: true; binding: Binding | null };

const fetcher = async (url: string) => {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch(url, { credentials: "include", signal: controller.signal });
    const body = await res.json() as Response;
    if (!res.ok) throw new Error(body.message ?? `HTTP ${res.status}`);
    return body;
  } catch {
    throw new Error("Commerce connection could not be checked. Try again shortly.");
  } finally {
    window.clearTimeout(timeout);
  }
};

const bindingFetcher = async (url: string): Promise<BindingResponse> => {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch(url, { credentials: "include", cache: "no-store", signal: controller.signal });
    const body = await res.json() as BindingResponse;
    if (!res.ok) throw new Error("Storefront binding status could not be checked. Try again shortly.");
    return body;
  } catch {
    throw new Error("Storefront binding status could not be checked. Try again shortly.");
  } finally {
    window.clearTimeout(timeout);
  }
};

type PancakeIntegrationContentProps = {
  shopsResponse?: Response;
  shopsError?: Error;
  shops: Shop[];
  selectedShop: string;
  setShopId: Dispatch<SetStateAction<string>>;
  resource: string;
  setResource: Dispatch<SetStateAction<string>>;
  onRefresh: () => void;
  onBind: () => void;
  action: "idle" | "binding" | "reconciling" | "error";
  actionMessage: string | null;
  resourceResponse: {
    data?: Response;
    error?: Error;
    isLoading: boolean;
  };
  bindingResponse?: BindingResponse;
  bindingError?: Error;
  onBindingRefresh: () => void;
};

type PancakeIntegrationControlsProps = Omit<
  PancakeIntegrationContentProps,
  "shopsResponse" | "shopsError"
>;

function PancakeIntegrationControls({
  shops,
  selectedShop,
  setShopId,
  resource,
  setResource,
  onRefresh,
  onBind,
  action,
  actionMessage,
  resourceResponse,
  bindingResponse,
  bindingError,
  onBindingRefresh,
}: PancakeIntegrationControlsProps) {
  const bindingLookup = resolvePancakeBindingLookup(bindingResponse, bindingError);
  const resources = [
    "orders",
    "customers",
    "products",
    "order_tags",
    "e_invoices",
    "warehouses",
    "inventory_histories",
    "order_source",
    "employees",
  ];

  return (
    <>
      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <label className="text-xs font-medium text-neutral-600">
          Shop
          <select
            aria-label="Commerce shop"
            value={selectedShop}
            onChange={(event) => setShopId(event.target.value)}
            className="mt-1 block h-10 w-full rounded border border-neutral-300 px-2 py-2 text-sm"
          >
            <option value="">Choose a shop</option>
            {shops.map((shop) => (
              <option key={shop.id} value={shop.id}>
                {shop.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-neutral-600">
          View
          <select
            aria-label="Commerce resource"
            value={resource}
            onChange={(event) => setResource(event.target.value)}
            className="mt-1 block h-10 w-full rounded border border-neutral-300 px-2 py-2 text-sm"
          >
            {resources.map((item) => (
              <option key={item} value={item}>
                {item.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onRefresh} className="self-end">
            Refresh shops
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={onBind}
            disabled={!selectedShop || action === "binding" || action === "reconciling"}
            className="self-end"
          >
            {action === "binding" ? "Connecting…" : action === "reconciling" ? "Syncing…" : "Use for storefront"}
          </Button>
        </div>
      </div>
      <div className="mt-3 rounded-md border border-neutral-200 bg-white p-3 text-xs" aria-live="polite">
        <p className="font-semibold text-neutral-900">Storefront projection</p>
        {bindingLookup.state === "loading" ? (
          <p className="mt-1 text-neutral-500">Checking the active storefront binding…</p>
        ) : bindingLookup.state === "error" ? (
          <div className="mt-1 flex flex-wrap items-center gap-2 text-red-700" role="alert">
            <span>{bindingLookup.message}</span>
            <Button type="button" variant="outline" size="sm" onClick={onBindingRefresh}>
              Retry status
            </Button>
          </div>
        ) : bindingLookup.state === "ready" ? (
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-neutral-600">
            <span>Shop {bindingLookup.binding.shopId}</span>
            <span className={bindingLookup.binding.reconcileStatus === "completed" ? "text-green-700" : bindingLookup.binding.reconcileStatus === "failed" ? "text-red-700" : "text-amber-700"}>
              {bindingLookup.binding.reconcileStatus === "completed" ? "Live projection" : bindingLookup.binding.reconcileStatus === "failed" ? "Sync failed" : `Sync ${bindingLookup.binding.reconcileStatus}`}
            </span>
            <span>{bindingLookup.binding.lastAppliedCount} catalog rows applied</span>
          </div>
        ) : (
          <p className="mt-1 text-amber-700">Credentials are available, but no shop is bound to the storefront projection.</p>
        )}
        {bindingLookup.state === "ready" && bindingLookup.binding.lastError ? <p className="mt-1 text-red-700">{bindingLookup.binding.lastError}</p> : null}
      </div>
      <div className="mt-4 grid gap-3 rounded-md border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-600 sm:grid-cols-3">
        <div>
          <p className="font-semibold text-neutral-900">Storefront</p>
          <p className="mt-1">Creates COD orders with the customer and delivery details.</p>
        </div>
        <div>
          <p className="font-semibold text-neutral-900">Operations</p>
          <p className="mt-1">Confirms, packs, and sends the order to J&amp;T through its shipment workflow.</p>
        </div>
        <div>
          <p className="font-semibold text-neutral-900">CMS</p>
          <p className="mt-1">Controls presentation and reads the synced catalog/order projection; it does not rewrite POS status.</p>
        </div>
      </div>
      <div aria-live="polite" className="mt-3 rounded-md bg-neutral-50 p-3 text-xs text-neutral-600">
        {resourceResponse.error ? (
          <span className="text-red-600">{resourceResponse.error.message}</span>
        ) : resourceResponse.isLoading ? (
          <span className="inline-block h-3 w-48 animate-pulse rounded bg-neutral-200" aria-label="Loading commerce data" />
        ) : (
          `${Array.isArray(resourceResponse.data?.data) ? resourceResponse.data?.data.length : 0} records available for this view.`
        )}
      </div>
      {actionMessage ? (
        <p className={`mt-3 text-xs ${action === "error" ? "text-red-600" : "text-green-700"}`} role="status">
          {actionMessage}
        </p>
      ) : null}
    </>
  );
}

function PancakeIntegrationContent({
  shopsResponse,
  shopsError,
  ...controls
}: PancakeIntegrationContentProps) {
  if (!shopsResponse && !shopsError) {
    return (
      <div aria-label="Loading commerce connection" aria-live="polite" className="mt-4 space-y-3 rounded-md bg-neutral-50 p-3">
        <div className="h-3 w-2/5 animate-pulse rounded bg-neutral-200" />
        <div className="h-3 w-3/5 animate-pulse rounded bg-neutral-200" />
      </div>
    );
  }
  if (shopsError) {
    return <p className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{shopsError.message}</p>;
  }
  if (!shopsResponse?.configured) {
    return <p className="mt-4 rounded-md bg-neutral-50 p-3 text-sm text-neutral-600">{shopsResponse?.message ?? "Commerce integration is not configured."}</p>;
  }

  return <PancakeIntegrationControls {...controls} />;
}

export default function PancakeIntegrationCard() {
  const { data: shopsResponse, error: shopsError, mutate } = useSWR<Response>("/api/admin/integrations/pancake?resource=shops", fetcher, { revalidateOnFocus: false });
  const { data: bindingResponse, error: bindingError, mutate: mutateBinding } = useSWR<BindingResponse>(
    "/api/admin/integrations/pancake/bindings",
    bindingFetcher,
    {
      revalidateOnFocus: false,
      // Reconciliation can span multiple bounded Worker jobs. Keep the
      // operator view truthful while it is running, then stop polling once a
      // terminal state is persisted.
      refreshInterval: (latest) => latest?.binding?.reconcileStatus === "running" ? 3_000 : 0,
    },
  );
  const shops = Array.isArray(shopsResponse?.data) ? shopsResponse.data as Shop[] : [];
  const [shopId, setShopId] = useState("");
  const [resource, setResource] = useState("orders");
  const [action, setAction] = useState<"idle" | "binding" | "reconciling" | "error">("idle");
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const selectedShop = shopId || (shops[0] ? String(shops[0].id) : "");
  const resourceResponse = useSWR<Response>(
    selectedShop ? `/api/admin/integrations/pancake?resource=${resource}&shopId=${selectedShop}&limit=10` : null,
    fetcher,
    { revalidateOnFocus: false },
  );

  async function bindAndReconcile() {
    if (!selectedShop) return;
    setAction("binding");
    setActionMessage(null);
    try {
      const bind = await fetch("/api/admin/integrations/pancake/bindings", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": `pancake-binding-${selectedShop}-${crypto.randomUUID()}`,
        },
        body: JSON.stringify({ shopId: selectedShop }),
      });
      if (!bind.ok) throw new Error("The selected commerce shop could not be connected.");
      setAction("reconciling");
      const reconcile = await fetch(`/api/admin/integrations/pancake/${encodeURIComponent(selectedShop)}/reconcile`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": `pancake-reconcile-${selectedShop}-${crypto.randomUUID()}`,
        },
        body: JSON.stringify({ reset: true, limit: 100 }),
      });
      if (!reconcile.ok) throw new Error("The catalog connection was saved, but reconciliation could not start.");
      setAction("idle");
      setActionMessage("Storefront catalog reconciliation started. Refresh the storefront after it completes.");
      await mutateBinding();
    } catch (error) {
      setAction("error");
      setActionMessage(error instanceof Error ? error.message : "Catalog setup failed.");
    }
  }

  return (
    <section className="max-w-4xl rounded-lg border border-neutral-200 bg-white p-5 shadow-sm">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
        <div>
          <h2 className="text-base font-semibold">Commerce integration</h2>
          <p className="mt-1 max-w-2xl text-sm text-neutral-500">Use the connected commerce platform as the operational source for products, inventory, orders, customers, and delivery progress. This CMS keeps the storefront presentation and read-only integration context in sync.</p>
        </div>
        <span className={`w-fit rounded-full px-2.5 py-1 text-xs font-medium ${shopsError ? "bg-red-50 text-red-700" : bindingResponse?.binding?.reconcileStatus === "completed" ? "bg-green-50 text-green-700" : shopsResponse?.configured ? "bg-amber-50 text-amber-700" : "bg-neutral-100 text-neutral-500"}`}>
          {shopsError ? "Unavailable" : bindingResponse?.binding?.reconcileStatus === "completed" ? "Live" : shopsResponse ? (shopsResponse.configured ? "Credentials ready" : "Not connected") : "Checking"}
        </span>
      </div>
      <PancakeIntegrationContent
        shopsResponse={shopsResponse}
        shopsError={shopsError}
        shops={shops}
        selectedShop={selectedShop}
        setShopId={setShopId}
        resource={resource}
        setResource={setResource}
        onRefresh={() => void mutate()}
        onBind={() => void bindAndReconcile()}
        action={action}
        actionMessage={actionMessage}
        resourceResponse={resourceResponse}
        bindingResponse={bindingResponse}
        bindingError={bindingError}
        onBindingRefresh={() => void mutateBinding()}
      />
    </section>
  );
}
