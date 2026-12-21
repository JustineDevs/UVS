"use client";

import useSWR from "swr";
import PancakeIntegrationCard from "./PancakeIntegrationCard";
import type { IntegrationHealthEntry } from "@/app/api/admin/integration-health/route";
import { Button } from "@/components/ui/button";
import { AdminPageShell } from "@/components/admin-console";
import {
  IntegrationHealthBanner,
  IntegrationHealthResults,
} from "./IntegrationHealthViews";

function IntegrationHealthSkeleton() {
  return (
    <div aria-label="Loading integration health" aria-live="polite" className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => <div key={index} className="h-24 animate-pulse rounded-lg border bg-muted/40" />)}
      </div>
      <div className="overflow-hidden rounded-lg border bg-white p-4">
        <div className="min-w-[680px] animate-pulse space-y-4">
          <div className="grid grid-cols-6 gap-4 border-b pb-3">{Array.from({ length: 6 }, (_, index) => <div key={index} className="h-3 rounded bg-muted" />)}</div>
          {Array.from({ length: 4 }, (_, row) => <div key={row} className="grid grid-cols-6 gap-4 border-b py-5 last:border-0">{Array.from({ length: 6 }, (_, column) => <div key={column} className="h-4 rounded bg-muted/70" />)}</div>)}
        </div>
      </div>
    </div>
  );
}

export default function IntegrationHealthPage() {
  const { data, error, isLoading, mutate } = useSWR<{ entries: IntegrationHealthEntry[] }>(
    "/api/admin/integration-health",
    async (url: string) => {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 8_000);
      let res: Response;
      try {
        res = await fetch(url, { credentials: "include", signal: controller.signal });
      } catch {
        throw new Error("Integration health is temporarily unavailable. Try again shortly.");
      } finally {
        window.clearTimeout(timeout);
      }
      if (!res.ok) throw new Error("Integration health is temporarily unavailable. Try again shortly.");
      const body = await res.json().catch(() => null) as { message?: string; entries?: unknown } | null;
      if (!body || !Array.isArray(body.entries)) throw new Error("Integration health returned an invalid response.");
      return body as { entries: IntegrationHealthEntry[] };
    },
    { revalidateOnFocus: false },
  );
  const entries = data?.entries ?? [];

  return (
    <AdminPageShell
      title="Integration health"
      subtitle="Verify operational status, partner callbacks, configuration, and the last health check."
    >
      <div className="space-y-6">
      {!isLoading && !error ? <IntegrationHealthBanner entries={entries} /> : null}

      {isLoading ? <IntegrationHealthSkeleton /> : null}

      {!isLoading && !error ? <PancakeIntegrationCard /> : null}

      {!isLoading && !error ? <div className="flex justify-end">
        <Button
          variant="outline"
          size="sm"
          type="button"
          onClick={() => void mutate()}
          disabled={isLoading}
          className="rounded border border-outline-variant/30 px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container-low disabled:opacity-50"
        >
          {isLoading ? "Checking…" : "Check again"}
        </Button>
      </div> : null}

      {error ? (
        <div className="flex flex-col items-center gap-3 py-12 text-center">
          <p className="text-sm text-red-600" role="alert">
            {error instanceof Error ? error.message : "Failed to load"}
          </p>
          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={() => void mutate()}
          >
            Check again
          </Button>
        </div>
      ) : !isLoading ? (
        <IntegrationHealthResults entries={entries} />
      ) : null}
      </div>
    </AdminPageShell>
  );
}
