"use client";

import {
  staffHasPermission,
  type PlatformRuntimeSettings,
} from "@universal-music-store/platform-data";
import {
  Activity,
  AlertTriangle,
  Building2,
  Check,
  Link2,
  MapPin,
  Save,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { readResponseJson } from "@/lib/read-response-json";
import { useSession } from "@/lib/auth-client";

const inputClass =
  "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none transition-[border-color,box-shadow] placeholder:text-slate-400 hover:border-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500";
const labelClass = "mb-1.5 block text-xs font-semibold tracking-wide text-slate-700";

type TextFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (_value: string) => void;
  disabled: boolean;
  placeholder?: string;
  type?: "text" | "email" | "url";
  autoComplete?: string;
};

function TextField({ id, label, value, onChange, disabled, placeholder, type = "text", autoComplete }: TextFieldProps) {
  return (
    <div className="min-w-0">
      <label className={labelClass} htmlFor={id}>{label}</label>
      <input id={id} name={id} className={inputClass} type={type} value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} placeholder={placeholder} autoComplete={autoComplete} spellCheck={type === "text" ? undefined : false} />
    </div>
  );
}

function NumberField({ id, label, value, onChange, disabled }: { id: string; label: string; value: number; onChange: (_value: number) => void; disabled: boolean }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);

  return (
    <div className="min-w-0">
      <label className={labelClass} htmlFor={id}>{label}</label>
      <input id={id} name={id} className={inputClass} type="number" inputMode="numeric" min={0} value={draft} onChange={(event) => { const raw = event.target.value.trim(); setDraft(raw); if (!raw) return; const next = Number(raw); if (Number.isFinite(next)) onChange(next); }} onBlur={() => { if (!draft) setDraft(String(value)); }} disabled={disabled} />
    </div>
  );
}

function SettingsSection({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children: ReactNode }) {
  return (
    <fieldset className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <legend className="sr-only">{title}</legend>
      <div className="mb-5 flex items-start gap-3 border-b border-slate-100 pb-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700">{icon}</span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-950">{title}</h2>
          <p className="mt-1 text-sm leading-5 text-slate-500">{description}</p>
        </div>
      </div>
      {children}
    </fieldset>
  );
}

export function PlatformRuntimeSettingsEditor() {
  const { data: session } = useSession();
  const canWrite = staffHasPermission(session?.user?.permissions ?? [], "settings:write");
  const [settings, setSettings] = useState<PlatformRuntimeSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    fetch("/api/admin/runtime-settings", { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        const body = await readResponseJson<{ data?: PlatformRuntimeSettings; error?: string }>(response, {});
        if (!response.ok || !body.data) throw new Error(body.error ?? response.statusText);
        if (!cancelled) setSettings(body.data);
      })
      .catch((reason: unknown) => { if (!cancelled) setError(reason instanceof Error ? reason.message : "Unable to load settings"); });
    return () => { cancelled = true; };
  }, [loadAttempt]);

  if (error && !settings) return <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800" role="alert"><AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" /><div><p className="font-semibold">Runtime settings could not load</p><p className="mt-1">{error}</p><Button type="button" variant="outline" className="mt-4" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>Try again</Button></div></div>;
  if (!settings) return <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-sm">Loading runtime settings…</div>;

  const update = (patch: Partial<PlatformRuntimeSettings>) => setSettings((current) => current ? { ...current, ...patch } : current);
  const updateLimits = (key: keyof PlatformRuntimeSettings["rateLimits"], value: number) => setSettings((current) => current ? { ...current, rateLimits: { ...current.rateLimits, [key]: value } } : current);
  const updatePickup = (key: keyof PlatformRuntimeSettings["pickup"], value: string) => setSettings((current) => current ? { ...current, pickup: { ...current.pickup, [key]: value } } : current);
  const updateLink = (key: keyof PlatformRuntimeSettings["policyLinks"], value: string) => setSettings((current) => current ? { ...current, policyLinks: { ...current.policyLinks, [key]: value } } : current);

  const save = async () => {
    if (!canWrite) return;
    setSaving(true); setSaved(false); setError(null);
    try {
      const response = await fetch("/api/admin/runtime-settings", { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json", "Idempotency-Key": `runtime-settings-${crypto.randomUUID()}` }, body: JSON.stringify(settings) });
      const body = await readResponseJson<{ data?: PlatformRuntimeSettings; error?: string }>(response, {});
      if (!response.ok || !body.data) throw new Error(body.error ?? response.statusText);
      setSettings(body.data); setSaved(true);
    } catch (reason: unknown) { setError(reason instanceof Error ? reason.message : "Unable to save settings"); }
    finally { setSaving(false); }
  };

  return (
    <form className="max-w-5xl space-y-5" aria-labelledby="runtime-settings-form-title" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50/80 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-900 text-white"><Settings2 className="size-5" aria-hidden="true" /></span>
          <div><h2 id="runtime-settings-form-title" className="text-base font-semibold text-slate-950">Store runtime settings</h2><p className="mt-1 max-w-2xl text-sm leading-5 text-slate-600">Organization-scoped defaults for the storefront and operations. Secrets and provider credentials stay in deployment environment variables.</p></div>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800"><ShieldCheck className="size-3.5" aria-hidden="true" />Organization scoped</span>
      </div>

      <SettingsSection icon={<Building2 className="size-5" aria-hidden="true" />} title="Store identity" description="The public identity and regional defaults used by customer-facing pages.">
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField id="runtime-store-name" label="Store name" value={settings.storeName} onChange={(value) => update({ storeName: value })} disabled={!canWrite} />
          <TextField id="runtime-support-email" label="Support email" type="email" autoComplete="email" value={settings.supportEmail} onChange={(value) => update({ supportEmail: value })} disabled={!canWrite} />
          <TextField id="runtime-locale" label="CMS locale" value={settings.cmsLocale} onChange={(value) => update({ cmsLocale: value })} disabled={!canWrite} />
          <TextField id="runtime-country" label="Merchant country" value={settings.merchantCountry} onChange={(value) => update({ merchantCountry: value.toUpperCase() })} disabled={!canWrite} />
        </div>
      </SettingsSection>

      <section className={`rounded-xl border p-5 shadow-sm sm:p-6 ${settings.maintenanceMode ? "border-amber-300 bg-amber-50" : "border-slate-200 bg-white"}`} aria-labelledby="maintenance-title">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3"><span className={`grid size-10 shrink-0 place-items-center rounded-xl ${settings.maintenanceMode ? "bg-amber-200 text-amber-900" : "bg-slate-100 text-slate-700"}`}><Activity className="size-5" aria-hidden="true" /></span><div><h2 id="maintenance-title" className="text-base font-semibold text-slate-950">Store availability</h2><p className="mt-1 text-sm leading-5 text-slate-600">Pause customer-facing storefront traffic while you perform a controlled update.</p></div></div>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 shadow-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/30"><input type="checkbox" name="maintenanceMode" checked={settings.maintenanceMode} onChange={(event) => update({ maintenanceMode: event.target.checked })} disabled={!canWrite} className="size-4 accent-primary" />Maintenance mode</label>
        </div>
        {settings.maintenanceMode ? <p className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-white/70 p-3 text-sm text-amber-900"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />Customers will see the maintenance status page. Save only when the storefront should be unavailable.</p> : null}
      </section>

      <SettingsSection icon={<Link2 className="size-5" aria-hidden="true" />} title="Policy links" description="Keep customer support and legal destinations aligned with the storefront navigation.">
        <div className="grid gap-5 sm:grid-cols-2">{(["shipping", "returns", "terms", "privacy", "cookies", "accessibility", "warrantyPdf"] as const).map((key) => <TextField key={key} id={`runtime-policy-${key}`} label={key === "warrantyPdf" ? "Warranty PDF" : key} type={key === "warrantyPdf" ? "url" : "text"} value={settings.policyLinks[key]} onChange={(value) => updateLink(key, value)} disabled={!canWrite} placeholder={key === "warrantyPdf" ? "https://… or leave blank" : `/${key}`} />)}</div>
      </SettingsSection>

      <SettingsSection icon={<SlidersHorizontal className="size-5" aria-hidden="true" />} title="Operational controls" description="Tune retention, inventory warnings, and checkout request protection.">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4"><NumberField id="runtime-retention" label="Retention days" value={settings.retentionDays} onChange={(value) => update({ retentionDays: value })} disabled={!canWrite} /><NumberField id="runtime-low-stock" label="Low-stock threshold" value={settings.lowStockThreshold} onChange={(value) => update({ lowStockThreshold: value })} disabled={!canWrite} /><NumberField id="runtime-checkout-limit" label="Checkout intents / minute" value={settings.rateLimits.checkoutIntentPerMinute} onChange={(value) => updateLimits("checkoutIntentPerMinute", value)} disabled={!canWrite} /><NumberField id="runtime-checkout-burst" label="Checkout burst / minute" value={settings.rateLimits.checkoutBurstPerMinute} onChange={(value) => updateLimits("checkoutBurstPerMinute", value)} disabled={!canWrite} /></div>
      </SettingsSection>

      <SettingsSection icon={<Settings2 className="size-5" aria-hidden="true" />} title="Feature flags" description="Control bounded storefront and operations capabilities without changing deployment secrets.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(["reviews", "experiments"] as const).map((key) => <label key={key} className="flex min-h-11 items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/30"><input type="checkbox" checked={settings.featureFlags[key]} onChange={(event) => setSettings((current) => current ? { ...current, featureFlags: { ...current.featureFlags, [key]: event.target.checked } } : current)} disabled={!canWrite} className="size-4 accent-primary" />{key}</label>)}
        </div>
      </SettingsSection>

      <SettingsSection icon={<MapPin className="size-5" aria-hidden="true" />} title="Pickup location" description="The operational pickup details used when the order flow needs a local handoff.">
        <div className="grid gap-5 sm:grid-cols-2">{(["name", "phone", "province", "city", "area", "address"] as const).map((key) => <TextField key={key} id={`runtime-pickup-${key}`} label={key} autoComplete={key === "phone" ? "tel" : undefined} value={settings.pickup[key]} onChange={(value) => updatePickup(key, value)} disabled={!canWrite} />)}</div>
      </SettingsSection>

      {error ? <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p> : null}
      <div className="sticky bottom-0 z-10 -mx-1 flex flex-col gap-3 border-t border-slate-200 bg-background/95 px-1 py-4 backdrop-blur sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-slate-500" role="status">{canWrite ? "Changes apply to this organization after saving." : "You have read-only access to runtime settings."}</p><div className="flex items-center gap-3">{saved ? <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700"><Check className="size-4" aria-hidden="true" />Saved for this organization</span> : null}<Button type="submit" disabled={!canWrite || saving}><Save className="mr-2 size-4" aria-hidden="true" />{saving ? "Saving…" : "Save settings"}</Button></div></div>
    </form>
  );
}
