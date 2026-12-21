"use client";

import type { IntegrationHealthEntry } from "@/app/api/admin/integration-health/route";

const STATUS_STYLES: Record<IntegrationHealthEntry["status"], { bg: string; text: string; label: string }> = {
  healthy: { bg: "bg-green-50", text: "text-green-800", label: "Healthy" },
  degraded: { bg: "bg-amber-50", text: "text-amber-800", label: "Degraded" },
  down: { bg: "bg-red-50", text: "text-red-800", label: "Down" },
  unconfigured: { bg: "bg-neutral-100", text: "text-neutral-500", label: "Unconfigured" },
};

const WEBHOOK_STYLES: Record<IntegrationHealthEntry["webhookStatus"], string> = {
  healthy: "text-green-700",
  failing: "text-red-700",
  unknown: "text-neutral-400",
};

function callbackStatusLabel(status: IntegrationHealthEntry["webhookStatus"]): string {
  if (status === "healthy") return "OK";
  if (status === "failing") return "Issue";
  return "Unknown";
}

export function IntegrationHealthBanner({
  entries,
}: {
  entries: IntegrationHealthEntry[];
}) {
  const pancakeStatus = entries.find((entry) => entry.provider === "pancake")?.status;
  const operationalCount = entries.filter((entry) => entry.status === "healthy").length;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-outline-variant/20 bg-surface-container-lowest px-4 py-3">
      <div>
        <p className="text-sm font-semibold text-foreground">System connections</p>
        <p className="text-xs text-muted-foreground">Shipping, POS, and callback health in one view.</p>
      </div>
      <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-800">
        {pancakeStatus === "down"
          ? "Commerce check unavailable"
          : pancakeStatus === "unconfigured"
            ? "Commerce not connected"
            : `${operationalCount} / ${entries.length} provider checks healthy`}
      </span>
    </div>
  );
}

export function IntegrationHealthCounts({
  entries,
}: {
  entries: IntegrationHealthEntry[];
}) {
  const counts = {
    healthy: entries.filter((entry) => entry.status === "healthy").length,
    degraded: entries.filter((entry) => entry.status === "degraded").length,
    down: entries.filter((entry) => entry.status === "down").length,
  };

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <div className="rounded-lg border p-4">
        <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">Healthy</p>
        <p className="mt-1 text-3xl font-bold text-green-700">{counts.healthy}</p>
      </div>
      <div className="rounded-lg border p-4">
        <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">Degraded</p>
        <p className="mt-1 text-3xl font-bold text-amber-700">{counts.degraded}</p>
      </div>
      <div className="rounded-lg border p-4">
        <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">Down</p>
        <p className="mt-1 text-3xl font-bold text-red-700">{counts.down}</p>
      </div>
    </div>
  );
}

export function IntegrationHealthTable({
  entries,
}: {
  entries: IntegrationHealthEntry[];
}) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b bg-neutral-50">
            <th className="px-4 py-3 text-left font-medium text-neutral-600">Provider</th>
            <th className="px-4 py-3 text-left font-medium text-neutral-600">Status</th>
            <th className="px-4 py-3 text-left font-medium text-neutral-600">Library</th>
            <th className="px-4 py-3 text-left font-medium text-neutral-600">Callbacks</th>
            <th className="px-4 py-3 text-left font-medium text-neutral-600">Config</th>
            <th className="px-4 py-3 text-left font-medium text-neutral-600">Note</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => {
            const status = STATUS_STYLES[entry.status];
            return (
              <tr key={entry.provider} className="border-b last:border-0">
                <td className="px-4 py-3 font-medium capitalize">{entry.provider}</td>
                <td className="px-4 py-3">
                  <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${status.bg} ${status.text}`}>
                    {status.label}
                  </span>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-neutral-600">{entry.sdkVersion ?? "N/A"}</td>
                <td className="px-4 py-3">
                  <span className={`text-xs font-medium ${WEBHOOK_STYLES[entry.webhookStatus]}`}>
                    {callbackStatusLabel(entry.webhookStatus)}
                  </span>
                  {entry.lastWebhookAt ? (
                    <span className="mt-0.5 block text-[10px] text-neutral-400">
                      {new Date(entry.lastWebhookAt).toLocaleDateString("en-PH", { timeZone: "Asia/Manila" })}
                    </span>
                  ) : null}
                </td>
                <td className="px-4 py-3">
                  <span className={entry.envPresent ? "text-green-700" : "text-neutral-400"}>
                    {entry.envPresent ? "Set" : "Not set"}
                  </span>
                </td>
                <td className="max-w-[200px] truncate px-4 py-3 text-xs text-neutral-500">{entry.note}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function IntegrationHealthResults({
  entries,
}: {
  entries: IntegrationHealthEntry[];
}) {
  return (
    <>
      <IntegrationHealthCounts entries={entries} />
      <IntegrationHealthTable entries={entries} />
    </>
  );
}
