"use client";

import { useEffect } from "react";

type Props = { slug: string; kind: "page" | "blog" };

type CmsPreviewBootstrapMessage = {
  source: "cms-preview-bootstrap";
  bootstrap: string;
};

export function parseCmsPreviewBootstrapMessage(
  data: unknown,
): CmsPreviewBootstrapMessage | null {
  if (!data || typeof data !== "object") return null;
  const candidate = data as { source?: unknown; bootstrap?: unknown };
  if (candidate.source !== "cms-preview-bootstrap") return null;
  if (typeof candidate.bootstrap !== "string" || candidate.bootstrap.length > 4096) return null;
  return {
    source: "cms-preview-bootstrap",
    bootstrap: candidate.bootstrap,
  };
}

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
    const controller = new AbortController();
    let requestPending = false;
    const onMessage = (event: MessageEvent) => {
      if (event.source !== host || (origin ? event.origin !== origin : event.origin !== "null")) return;
      const data = parseCmsPreviewBootstrapMessage(event.data);
      if (!data) return;
      if (requestPending) return;
      requestPending = true;
      void fetch("/api/cms/preview/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        signal: controller.signal,
        body: JSON.stringify({ slug, kind, bootstrap: data.bootstrap }),
      }).then((response) => {
        if (!controller.signal.aborted && response.ok) window.location.reload();
        if (!response.ok) requestPending = false;
      }).catch(() => {
        if (!controller.signal.aborted) requestPending = false;
      });
    };
    window.addEventListener("message", onMessage);
    host.postMessage({ source: "cms-preview-ready" }, origin ?? "*");
    return () => {
      controller.abort();
      window.removeEventListener("message", onMessage);
    };
  }, [kind, slug]);

  return <main className="grid min-h-screen place-items-center bg-slate-50 p-8 text-sm text-slate-600">Waiting for a secure preview session…</main>;
}
