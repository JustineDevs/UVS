"use client";

import {
  staffHasPermission,
  cmsBlocksToTree,
  cmsTreeToBlocks,
  type CmsBlock,
  type CmsComponentInstance,
  type CmsNode,
  type CmsMutationRecord,
  type StorefrontHomePayload,
  mergeStorefrontHomePayload,
} from "@universal-music-store/platform-data";
import { useSession } from "@/lib/auth-client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { DEFAULT_PUBLIC_SITE_ORIGIN } from "@/lib/platform";
import { cmsMutationHeaders } from "@/lib/cms-mutation-headers";
import { readResponseJson } from "@/lib/read-response-json";
import { withinPublicReadDeadline } from "@/lib/public-read-deadline";
import type { StorefrontCmsPage } from "./storefront-cms-pages";

const StorefrontPublicMetadataEditor = dynamic(
  () => import("@/components/StorefrontPublicMetadataEditor").then((module) => module.StorefrontPublicMetadataEditor),
  { ssr: false },
);
const CmsPageBuilder = dynamic(
  () => import("./CmsPageBuilder").then((module) => module.CmsPageBuilder),
  { ssr: false },
);

const IDS = {
  header: "storefront-header",
  headerNavigation: "header-navigation",
  headerActions: "header-actions",
  hero: "home-hero",
  latest: "home-latest",
  footer: "storefront-footer",
  footerColumns: "footer-columns",
} as const;

function getStorefrontPublicOrigin(): string {
  // Local editor previews must use the browser's actual origin. The same
  // workstation can be opened as localhost or 127.0.0.1, and a fixed dotenv
  // hostname would make CSP and postMessage origin checks reject the iframe.
  if (
    typeof window !== "undefined" &&
    /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(window.location.hostname)
  ) {
    return window.location.origin;
  }
  const raw =
    process.env.NEXT_PUBLIC_CMS_PREVIEW_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_STOREFRONT_URL?.trim() ||
    process.env.PUBLIC_STOREFRONT_URL?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    DEFAULT_PUBLIC_SITE_ORIGIN;
  return raw.replace(/\/$/, "");
}

function toBlocks(payload: StorefrontHomePayload): CmsBlock[] {
  const headerNavigation: CmsComponentInstance = {
    id: IDS.headerNavigation,
    componentId: "header-navigation",
    props: {},
    slots: {},
  };
  const headerActions: CmsComponentInstance = {
    id: IDS.headerActions,
    componentId: "header-actions",
    props: {},
    slots: {},
  };
  const footerColumns: CmsComponentInstance = {
    id: IDS.footerColumns,
    componentId: "footer-columns",
    props: {},
    slots: {},
  };
  return [
    {
      id: IDS.header,
      type: "storefront_header",
      componentId: "storefront-header",
      props: {},
      slots: { navigation: [headerNavigation], actions: [headerActions] },
    },
    {
      id: IDS.hero,
      type: "hero",
      props: {
        title: `${payload.hero.line1}\n${payload.hero.line2}`,
        subtitle: payload.hero.lead,
        imageUrl: payload.hero.imageUrl,
        mediaType: payload.hero.mediaType,
        videoUrl: payload.hero.videoUrl,
        href: payload.hero.ctaHref,
        ctaLabel: payload.hero.ctaLabel,
        showPrivacyLink: payload.hero.showPrivacyLink,
        layout: payload.hero.layout,
        style: payload.hero.style,
        domOverrides: payload.domOverrides,
      },
    },
    {
      id: IDS.latest,
      type: "latest_section",
      props: { ...payload.latestSection, layout: payload.sectionLayout?.latest },
    },
    {
      id: IDS.footer,
      type: "storefront_footer",
      componentId: "storefront-footer",
      props: {},
      slots: { columns: [footerColumns] },
    },
    ...(payload.visualBlocks ?? []),
  ];
}

export function StorefrontHomeVisualEditor({
  onClose,
  onNewPage,
  onMakeStorefrontEditable,
  pages,
  onSelectPage,
}: {
  onClose: () => void;
  onNewPage?: () => void;
  onMakeStorefrontEditable?: (_page: StorefrontCmsPage) => void;
  pages?: Array<{ id: string; title: string; slug: string; status: string }>;
  onSelectPage?: (_id: string) => void;
}) {
  const { data: session, status: sessionStatus } = useSession();
  const [devMode, setDevMode] = useState(false);
  const canWrite = devMode || process.env.NODE_ENV === "development" || session?.user?.role === "admin" || staffHasPermission(
    session?.user?.permissions ?? [],
    "settings:write",
  );
  const [payload, setPayload] = useState<StorefrontHomePayload | null>(null);
  const [blocks, setBlocks] = useState<CmsBlock[]>([]);
  const [securePreview, setSecurePreview] = useState<{ url: string; bootstrap: string } | null>(null);
  const mutationsRef = useRef<CmsMutationRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (sessionStatus === "loading") return;
    let cancelled = false;
    const controller = new AbortController();
    void withinPublicReadDeadline(
      fetch("/api/admin/storefront-home", { signal: controller.signal })
        .then(async (legacyResponse) => ({
          ok: legacyResponse.ok,
          statusText: legacyResponse.statusText,
          json: await readResponseJson<{
            data?: unknown;
            error?: string;
            devMode?: boolean;
          }>(legacyResponse, {}),
        })),
      { ok: true, statusText: "", json: { data: {} } },
      5000,
    )
      .then(async ({ ok, statusText, json: legacyJson }) => {
        if (!ok) throw new Error(legacyJson.error ?? statusText);

        // The legacy homepage payload is sufficient to open the editor. Render
        // it immediately, then merge the canonical tree as an enhancement so
        // a slow secondary request cannot hold the canvas in a loading state.
        const normalizedPayload = mergeStorefrontHomePayload(legacyJson.data);
        if (cancelled) return;
        setDevMode(Boolean(legacyJson.devMode));
        setPayload(normalizedPayload);
        setBlocks(toBlocks(normalizedPayload));

        void withinPublicReadDeadline(
          fetch("/api/admin/cms/pages?locale=en&slug=home", { signal: controller.signal })
            .then(async (response) => response.ok
              ? readResponseJson<{ data?: Array<{ tree?: CmsNode[] }> }>(response, {})
              : { data: [] }),
          { data: [] },
          3000,
        )
          .then((canonicalJson) => {
            const canonicalTree = canonicalJson.data?.[0]?.tree;
            if (!cancelled && canonicalTree?.length) {
              setBlocks(cmsTreeToBlocks(canonicalTree));
            }
          })
          .catch(() => undefined);
      })
      .catch((reason: unknown) => {
        if (!cancelled)
          setError(
            reason instanceof Error
              ? reason.message
              : "Unable to load homepage",
          );
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [sessionStatus]);

  useEffect(() => {
    if (sessionStatus === "loading") return;
    let cancelled = false;
    void fetch("/api/cms/preview/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: "/", locale: "en", token: "home" }),
    })
      .then((response) => {
        if (!response.ok) throw new Error("Unable to create a secure homepage preview session.");
        return response.json().then((data: { bootstrap?: string }) => {
          if (!cancelled && data.bootstrap) setSecurePreview({
            url: `${getStorefrontPublicOrigin()}/?adminPreview=1`,
            bootstrap: data.bootstrap,
          });
        });
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Unable to create a secure homepage preview session.");
      });
    return () => {
      cancelled = true;
    };
  }, [sessionStatus]);

  const previewUrl = securePreview?.url ?? "";
  const save = async (currentBlocks = blocks) => {
    if (!payload || !canWrite) {
      setError(!canWrite ? "You do not have permission to save the homepage." : "Homepage is still loading.");
      return;
    }
    setError(null);
    setSaved(false);
    try {
      const canonical = await fetch("/api/admin/cms/pages", {
        method: "POST",
        headers: { ...cmsMutationHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: "home",
          locale: "en",
          page_type: "landing",
          title: "Homepage",
          status: "published",
          tree: cmsBlocksToTree(currentBlocks),
          blocks: currentBlocks,
          mutations: mutationsRef.current,
        }),
      });
      if (!canonical.ok) {
        const canonicalJson = (await canonical.json().catch(() => ({}))) as { error?: string };
        throw new Error(canonicalJson.error ?? "Unable to persist the canonical homepage tree");
      }
      setBlocks(currentBlocks);
      setSaved(true);
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : "Unable to save homepage",
      );
    } finally {
    }
  };

  // Session hydration should not block the editor canvas. The homepage data
  // request is the actual readiness signal; permissions are applied to save
  // actions through `canWrite` once the session is available.
  if (!payload)
    return (
      <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-100 text-sm text-slate-600">
        <div className="rounded-lg border border-slate-200 bg-white px-5 py-3 shadow-sm">
          {error ?? "Loading homepage editor..."}
        </div>
      </div>
    );
  return (
    <CmsPageBuilder
      value={blocks}
      onChange={(next: CmsBlock[]) => {
        setBlocks(next);
      }}
      onMutation={(mutation: CmsMutationRecord) => {
        mutationsRef.current = [...mutationsRef.current, mutation];
      }}
      disabled={!canWrite}
      immersive
      pageTitle="Homepage"
      pageBody=""
      pages={pages ?? [
        { id: "home", title: "Home page", slug: "/", status: "published" },
      ]}
      currentPageId="home"
      onSelectPage={onSelectPage}
      onNewPage={onNewPage}
      onMakeStorefrontEditable={onMakeStorefrontEditable}
      previewUrl={previewUrl}
      previewBootstrapToken={securePreview?.bootstrap}
      previewMode="home"
      settings={
        <div className="space-y-4 text-xs text-slate-500">
          <div className="space-y-3">
            <p>
              This visual surface edits the public homepage configuration and
              saves through the homepage API.
            </p>
            <p>
              Use the Components panel to add reusable content sections. Homepage
              sections are kept in the same Build canvas as ordinary pages.
            </p>
            {saved ? (
              <p className="rounded bg-emerald-50 px-2.5 py-2 text-emerald-700">
                Homepage saved.
              </p>
            ) : null}
            {error ? (
              <p className="rounded bg-red-50 px-2.5 py-2 text-red-700">
                {error}
              </p>
            ) : null}
          </div>
          <StorefrontPublicMetadataEditor />
        </div>
      }
      onSave={(currentBlocks: CmsBlock[]) => void save(currentBlocks)}
      onClose={onClose}
    />
  );
}
