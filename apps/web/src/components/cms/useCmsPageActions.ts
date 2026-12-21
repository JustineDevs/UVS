"use client";

import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import {
  cmsBlocksToTree,
  cmsTreeToBlocks,
  type CmsBlock,
  type CmsMutationRecord,
  type CmsNode,
} from "@universal-music-store/platform-data";
import { readResponseJson } from "@/lib/read-response-json";
import { getFileCmsPageBlocks } from "@/lib/cms-file-content";
import { cmsPreviewOrigin } from "./useCmsSecurePreview";
import type { CmsPageRow } from "./useCmsPageRows";

function idempotencyKey(scope: string): string {
  return globalThis.crypto?.randomUUID?.() ?? `${scope}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function emptyPage(): CmsPageRow {
  return {
    id: "",
    slug: "new-page",
    locale: "en",
    page_type: "static",
    title: "New page",
    body: "<p></p>",
    blocks: [],
    status: "draft",
    published_at: null,
    scheduled_publish_at: null,
    preview_token: null,
    meta_title: null,
    meta_description: null,
    canonical_url: null,
    og_image_url: null,
    json_ld: null,
    parent_slug: null,
    breadcrumb_label: null,
    version: 1,
  };
}

type CmsPageActionOptions = {
  rows: CmsPageRow[];
  setRows: Dispatch<SetStateAction<CmsPageRow[]>>;
  editing: CmsPageRow | null;
  setEditing: Dispatch<SetStateAction<CmsPageRow | null>>;
  canWrite: boolean;
  startInBuilder: boolean;
  showBlocksAdvancedJson: boolean;
  blocksJson: string;
  jsonLdText: string;
  newPageTitle: string;
  newPageSlug: string;
  newPageTemplate: string;
  setNewPageDialogOpen: Dispatch<SetStateAction<boolean>>;
  setShowStorefrontHome: Dispatch<SetStateAction<boolean>>;
  setSaveError: Dispatch<SetStateAction<string | null>>;
  setSlugWhenOpened: Dispatch<SetStateAction<string | null>>;
  setRedirectMessage: Dispatch<SetStateAction<string | null>>;
  setNewPageTitle: Dispatch<SetStateAction<string>>;
  setNewPageSlug: Dispatch<SetStateAction<string>>;
  setNewPageTemplate: Dispatch<SetStateAction<string>>;
  load: () => void;
  mutationsRef: MutableRefObject<CmsMutationRecord[]>;
  latestBlocksRef: MutableRefObject<CmsBlock[] | null>;
  saveRequestRef: MutableRefObject<{ fingerprint: string; key: string } | null>;
  slugWhenOpened: string | null;
};

export function useCmsPageActions({
  rows,
  setRows,
  editing,
  setEditing,
  canWrite,
  startInBuilder,
  showBlocksAdvancedJson,
  blocksJson,
  jsonLdText,
  newPageTitle,
  newPageSlug,
  newPageTemplate,
  setNewPageDialogOpen,
  setShowStorefrontHome,
  setSaveError,
  setSlugWhenOpened,
  setRedirectMessage,
  setNewPageTitle,
  setNewPageSlug,
  setNewPageTemplate,
  load,
  mutationsRef,
  latestBlocksRef,
  saveRequestRef,
  slugWhenOpened,
}: CmsPageActionOptions) {
  const openPage = (page: CmsPageRow) => {
    saveRequestRef.current = null;
    mutationsRef.current = [];
    setSlugWhenOpened(page.slug);
    setRedirectMessage(null);
    setSaveError(null);
    const nextBlocks: CmsBlock[] = Array.isArray(page.tree) && page.tree.length
      ? cmsTreeToBlocks(page.tree as CmsNode[])
      : Array.isArray(page.blocks) ? page.blocks as CmsBlock[] : [];
    latestBlocksRef.current = nextBlocks;
    setEditing({
      ...page,
      blocks: nextBlocks,
      parent_slug: page.parent_slug ?? null,
      breadcrumb_label: page.breadcrumb_label ?? null,
    });
  };

  const openNewPage = () => {
    if (!canWrite) return;
    if (startInBuilder) setShowStorefrontHome(false);
    setNewPageTitle("New page");
    setNewPageSlug("new-page");
    setNewPageTemplate("");
    setNewPageDialogOpen(true);
  };

  const createNewPageDraft = async () => {
    const template = rows.find((page) => page.id === newPageTemplate);
    const base = emptyPage();
    const slug = newPageSlug.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "new-page";
    const title = newPageTitle.trim() || "New page";
    const draft: CmsPageRow = template
      ? {
          ...base,
          title,
          slug,
          body: template.body,
          page_type: template.page_type,
          blocks: Array.isArray(template.tree) && template.tree.length
            ? cmsTreeToBlocks(template.tree as CmsNode[])
            : template.blocks,
        }
      : { ...base, title, slug };
    const draftBlocks = Array.isArray(draft.blocks)
      ? (draft.blocks as CmsBlock[])
      : [];
    setSaveError(null);
    const response = await fetch("/api/admin/cms/pages", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey("cms-page-create"),
      },
      body: JSON.stringify({
        slug: draft.slug,
        locale: draft.locale,
        page_type: draft.page_type,
        title: draft.title,
        body: draft.body,
        blocks: draftBlocks,
        tree: cmsBlocksToTree(draftBlocks),
        status: "draft",
      }),
    });
    const json = await readResponseJson<{ data?: CmsPageRow; error?: string }>(response, {});
    if (!response.ok || !json.data) {
      setSaveError(json.error ?? "Unable to create page");
      return;
    }
    saveRequestRef.current = null;
    latestBlocksRef.current = draftBlocks;
    mutationsRef.current = [];
    setSlugWhenOpened(json.data.slug);
    setRedirectMessage(null);
    setEditing({ ...json.data, blocks: draftBlocks });
    setNewPageDialogOpen(false);
    load();
  };

  const save = async (currentBlocks?: CmsBlock[], statusOverride?: string) => {
    if (!editing || !canWrite) {
      setSaveError(!canWrite ? "You do not have permission to save this page." : "No page is selected.");
      return;
    }
    setSaveError(null);
    let blocks: CmsBlock[] = currentBlocks ?? latestBlocksRef.current ?? (Array.isArray(editing.blocks)
      ? (editing.blocks as CmsBlock[])
      : []);
    if (!Array.isArray(blocks)) blocks = [];
    if (showBlocksAdvancedJson) {
      try {
        blocks = JSON.parse(blocksJson) as CmsBlock[];
        if (!Array.isArray(blocks)) throw new Error();
      } catch {
        setSaveError("Blocks must be a valid JSON array");
        return;
      }
    }
    let json_ld: unknown | null = null;
    if (jsonLdText.trim()) {
      try {
        json_ld = JSON.parse(jsonLdText) as unknown;
      } catch {
        setSaveError("JSON-LD must be valid JSON");
        return;
      }
    }
    if (editing.status === "scheduled" && !editing.scheduled_publish_at) {
      setSaveError("Choose a scheduled publish date before saving.");
      return;
    }
    const payload: Record<string, unknown> = {
      slug: editing.slug,
      locale: editing.locale,
      page_type: editing.page_type,
      title: editing.title,
      body: editing.body,
      blocks,
      tree: cmsBlocksToTree(blocks),
      mutations: mutationsRef.current,
      status: statusOverride ?? editing.status,
      published_at: editing.published_at,
      scheduled_publish_at: editing.scheduled_publish_at,
      preview_token: editing.preview_token,
      meta_title: editing.meta_title,
      meta_description: editing.meta_description,
      canonical_url: editing.canonical_url,
      og_image_url: editing.og_image_url,
      json_ld,
      parent_slug: editing.parent_slug,
      breadcrumb_label: editing.breadcrumb_label,
      ...(editing.id && editing.version ? { expectedVersion: editing.version } : {}),
    };
    if (editing.id) payload.id = editing.id;
    const saveFingerprint = JSON.stringify(payload);
    const saveRequestKey = saveRequestRef.current?.fingerprint === saveFingerprint
      ? saveRequestRef.current.key
      : idempotencyKey(editing.id ? `cms-page-${editing.id}` : "cms-page-new");
    saveRequestRef.current = { fingerprint: saveFingerprint, key: saveRequestKey };
    try {
      const endpoint = editing.id
        ? `/api/admin/cms/pages/${encodeURIComponent(editing.id)}`
        : "/api/admin/cms/pages";
      const response = await fetch(endpoint, {
        method: editing.id ? "PUT" : "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": saveRequestKey,
          ...(editing.id ? { "If-Match": String(editing.version ?? 1) } : {}),
        },
        body: JSON.stringify(payload),
      });
      const savedJson = await readResponseJson(response, {} as { data?: CmsPageRow; error?: string });
      if (!response.ok || !savedJson.data) throw new Error(savedJson.error ?? `Unable to save (${response.status})`);
      if (savedJson.data) {
        latestBlocksRef.current = Array.isArray(savedJson.data.blocks)
          ? savedJson.data.blocks as CmsBlock[]
          : blocks;
        setEditing(savedJson.data);
        setSlugWhenOpened(savedJson.data.slug);
        mutationsRef.current = [];
        saveRequestRef.current = null;
      }
      load();
    } catch (error: unknown) {
      setSaveError(error instanceof Error ? error.message : "Unable to save");
    }
  };

  const deletePage = async (pageId: string, closeCurrent = false) => {
    if (!canWrite) return;
    const page = rows.find((item) => item.id === pageId);
    if (!page || (page.slug.trim().toLowerCase() === "home" && rows.length <= 1)) return;
    if (!closeCurrent && !confirm(`Delete “${page.title || page.slug}”?`)) return;
    const response = await fetch(`/api/admin/cms/pages/${encodeURIComponent(pageId)}`, {
      method: "DELETE",
      headers: { "Idempotency-Key": idempotencyKey(`cms-page-delete-${pageId}`) },
    });
    if (!response.ok) {
      const json = (await response.json()) as { error?: string };
      setSaveError(json.error ?? "Unable to delete");
      return;
    }
    if (editing?.id === pageId || closeCurrent) setEditing(null);
    load();
  };

  const remove = async () => {
    if (!editing?.id || !canWrite || !confirm("Delete this page?")) return;
    await deletePage(editing.id, true);
  };

  const duplicatePage = async (pageId: string) => {
    if (!canWrite) return;
    const source = rows.find((item) => item.id === pageId);
    if (!source) return;
    const sourceSlug = source.slug.trim().replace(/^\/+|\/+$/g, "") || "page";
    const usedSlugs = new Set(rows.map((page) => page.slug.trim().toLowerCase()));
    const baseSlug = `${sourceSlug}-copy`;
    let slug = baseSlug;
    let suffix = 2;
    while (usedSlugs.has(slug.toLowerCase())) slug = `${baseSlug}-${suffix++}`;
    const response = await fetch("/api/admin/cms/pages", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey(`cms-page-duplicate-${pageId}`),
      },
      body: JSON.stringify({
        slug,
        locale: source.locale,
        page_type: source.page_type,
        title: `${source.title || source.slug} copy`,
        body: source.body,
        blocks: source.blocks,
        status: "draft",
        meta_title: source.meta_title,
        meta_description: source.meta_description,
        canonical_url: null,
        og_image_url: source.og_image_url,
        json_ld: source.json_ld,
        parent_slug: source.parent_slug,
        breadcrumb_label: source.breadcrumb_label,
      }),
    });
    const json = await readResponseJson<{ data?: CmsPageRow; error?: string }>(response, {});
    if (!response.ok || !json.data) {
      setSaveError(json.error ?? "Unable to duplicate page");
      return;
    }
    setSaveError(null);
    if (startInBuilder) setShowStorefrontHome(false);
    setRows((current) =>
      current.some((item) => item.id === json.data?.id)
        ? current
        : [...current, json.data as CmsPageRow],
    );
    openPage(json.data);
    load();
  };

  const makeStorefrontPageEditable = async (page: { title: string; slug: string }) => {
    if (!canWrite) return;
    const slug = page.slug.trim().replace(/^\/+|\/+$/g, "");
    const existing = rows.find((item) => item.slug.trim().replace(/^\/+|\/+$/g, "") === slug);
    if (existing) {
      if (startInBuilder) setShowStorefrontHome(false);
      openPage(existing);
      return;
    }
    const response = await fetch("/api/admin/cms/pages", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey(`cms-storefront-page-${slug}`),
      },
      body: JSON.stringify({
        slug,
        locale: "en",
        page_type: "static",
        title: page.title,
        body: "",
        blocks: getFileCmsPageBlocks(slug),
        status: "draft",
      }),
    });
    const json = await readResponseJson<{ data?: CmsPageRow; error?: string }>(response, {});
    if (!response.ok || !json.data) {
      setSaveError(json.error ?? "Unable to make storefront page editable");
      return;
    }
    setSaveError(null);
    if (startInBuilder) setShowStorefrontHome(false);
    openPage(json.data);
    load();
  };

  const previewPage = async (page: { title: string; slug: string; previewPath?: string }) => {
    const slug = page.slug.trim().replace(/^\/+|\/+$/g, "");
    const source = rows.find((item) => item.slug.trim().replace(/^\/+|\/+$/g, "") === slug);
    let url = page.previewPath
      ? `${cmsPreviewOrigin()}${page.previewPath}`
      : `${cmsPreviewOrigin()}/${encodeURIComponent(slug)}`;
    if (!slug || slug.toLowerCase() === "home") {
      url = `${cmsPreviewOrigin()}/`;
    } else if (source?.preview_token) {
      const previewWindow = window.open("about:blank", "_blank");
      if (!previewWindow) return;
      const response = await fetch("/api/cms/preview/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, locale: source.locale, token: source.preview_token }),
      });
      url = response.ok
        ? `${cmsPreviewOrigin()}/preview/p/${encodeURIComponent(slug)}`
        : `${cmsPreviewOrigin()}/p/${encodeURIComponent(slug)}`;
      previewWindow.location.href = url;
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const createSlugRedirect = async () => {
    if (
      !editing?.id ||
      !slugWhenOpened ||
      slugWhenOpened === editing.slug ||
      !canWrite
    )
      return;
    const from_path = `/p/${slugWhenOpened.replace(/^\/+/, "").replace(/^p\//, "")}`;
    const to_path = `/p/${editing.slug.replace(/^\/+/, "").replace(/^p\//, "")}`;
    const response = await fetch("/api/admin/cms/redirects", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey(`cms-redirect-${editing.id}`),
      },
      body: JSON.stringify({
        from_path,
        to_path,
        status_code: 301,
        active: true,
      }),
    });
    const json = (await response.json()) as { error?: string };
    setRedirectMessage(
      response.ok
        ? `Redirect saved: ${from_path} -> ${to_path}`
        : (json.error ?? "Could not create redirect"),
    );
  };

  return {
    openPage,
    openNewPage,
    createNewPageDraft,
    save,
    remove,
    deletePage,
    duplicatePage,
    makeStorefrontPageEditable,
    previewPage,
    createSlugRedirect,
  };
}
