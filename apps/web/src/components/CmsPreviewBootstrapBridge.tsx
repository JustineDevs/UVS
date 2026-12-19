"use client";

import { useEffect } from "react";

type Props = { slug: string; kind: "page" | "blog" };

function parentOrigin(): string | null {
  try {
    return document.referrer ? new URL(document.referrer).origin : null;
  } catch {
    return null;
  }
}

export function CmsPreviewBootstrapBridge({ slug, kind }: Props) {
  useEffect(() => {
    const origin = parentOrigin();
    const host = window.parent !== window ? window.parent : window.opener;
    if (!host) return;
    const onMessage = (event: MessageEvent) => {
      if (event.source !== host || (origin ? event.origin !== origin : event.origin !== "null")) return;
      const data = event.data;
      if (!data || typeof data !== "object" || data.source !== "cms-preview-bootstrap") return;
      if (typeof data.bootstrap !== "string" || data.bootstrap.length > 4096) return;
      void fetch("/api/cms/preview/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ slug, kind, bootstrap: data.bootstrap }),
      }).then((response) => {
        if (response.ok) window.location.reload();
      });
    };
    window.addEventListener("message", onMessage);
    host.postMessage({ source: "cms-preview-ready" }, origin ?? "*");
    return () => window.removeEventListener("message", onMessage);
  }, [kind, slug]);

  return <main className="grid min-h-screen place-items-center bg-slate-50 p-8 text-sm text-slate-600">Waiting for a secure preview session…</main>;
}
