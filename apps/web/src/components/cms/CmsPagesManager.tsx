"use client";

import { useSession } from "@/lib/auth-client";
import { useSearchParams } from "next/navigation";
import {
  staffHasPermission,
  type CmsBlock,
  type CmsMutationRecord,
} from "@universal-music-store/platform-data";
import { useEffect, useMemo, useRef, useState } from "react";
import { CmsNewPageDialog } from "./CmsNewPageDialog";
import { useCmsSecurePreview } from "./useCmsSecurePreview";
import { useCmsPageRows, type CmsPageRow } from "./useCmsPageRows";
import { useCmsPageActions } from "./useCmsPageActions";
import {
  CmsEditingWorkspace,
  CmsHomeWorkspace,
  CmsPageListWorkspace,
} from "./CmsPagesManagerViews";

export function CmsPagesManager({
  startInBuilder = false,
  onBuilderClose,
}: {
  startInBuilder?: boolean;
  onBuilderClose?: () => void;
}) {
  const { data: session, status } = useSession();
  const section = useSearchParams()?.get("section");
  const canWrite =
    process.env.NEXT_PUBLIC_AUTH_DISABLED === "true" ||
    process.env.NODE_ENV === "development" ||
    session?.user?.role === "admin" ||
    staffHasPermission(session?.user?.permissions ?? [], "content:write");
  const {
    rows,
    setRows,
    loadingRows,
    loadError,
    setLoadError,
    load,
  } = useCmsPageRows();
  const [editing, setEditing] = useState<CmsPageRow | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const mutationsRef = useRef<CmsMutationRecord[]>([]);
  const [blocksJson, setBlocksJson] = useState("[]");
  const [showBlocksAdvancedJson, setShowBlocksAdvancedJson] = useState(false);
  const [jsonLdText, setJsonLdText] = useState("");
  const [slugWhenOpened, setSlugWhenOpened] = useState<string | null>(null);
  const [redirectMessage, setRedirectMessage] = useState<string | null>(null);
  const [showStorefrontHome, setShowStorefrontHome] = useState(
    () => section === "home",
  );
  const [newPageDialogOpen, setNewPageDialogOpen] = useState(false);
  const [newPageTitle, setNewPageTitle] = useState("New page");
  const [newPageSlug, setNewPageSlug] = useState("new-page");
  const [newPageTemplate, setNewPageTemplate] = useState("");
  const latestBlocksRef = useRef<CmsBlock[] | null>(null);
  const saveRequestRef = useRef<{ fingerprint: string; key: string } | null>(null);

  useEffect(() => {
    setShowStorefrontHome(section === "home");
  }, [section]);
  useEffect(() => {
    if (!editing) return;
    setBlocksJson(JSON.stringify(editing.blocks ?? [], null, 2));
    setShowBlocksAdvancedJson(false);
    setJsonLdText(
      editing.json_ld == null ? "" : JSON.stringify(editing.json_ld, null, 2),
    );
  }, [editing]);

  const previewPageId = editing?.id ?? null;
  const previewSlug = editing?.slug ?? "";
  const previewLocale = editing?.locale ?? "en";
  const previewToken = editing?.preview_token ?? null;

  const securePreview = useCmsSecurePreview({
    pageId: previewPageId,
    slug: previewSlug,
    locale: previewLocale,
    previewToken,
    onError: setLoadError,
  });

  const {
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
  } = useCmsPageActions({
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
  });

  useEffect(() => {
    if (!startInBuilder || editing || loadingRows || showStorefrontHome || newPageDialogOpen) return;
    const homepage = rows.find((page) => {
      const slug = page.slug.trim().toLowerCase();
      return slug === "home" || slug === "/";
    });
    if (homepage) openPage(homepage);
    else setShowStorefrontHome(true);
  }, [editing, loadingRows, newPageDialogOpen, rows, showStorefrontHome, startInBuilder]);

  const newPageDialog = (
    <CmsNewPageDialog
      open={newPageDialogOpen}
      title={newPageTitle}
      slug={newPageSlug}
      templateId={newPageTemplate}
      templates={rows}
      onTitleChange={setNewPageTitle}
      onSlugChange={setNewPageSlug}
      onTemplateChange={setNewPageTemplate}
      onClose={() => setNewPageDialogOpen(false)}
      onCreate={() => void createNewPageDraft()}
    />
  );

  // Home is backed by the native homepage editor rather than a CMS page row,
  // but it still belongs in the same page switcher as every editable page.
  const builderPages = useMemo(
    () => [
      { id: "home", title: "Home page", slug: "/", status: "published" },
      ...rows.filter((page) => {
        const slug = page.slug.trim().replace(/^\/+|\/+$/g, "").toLowerCase();
        return slug !== "home";
      }),
    ],
    [rows],
  );
  const builderPageOptions = useMemo(
    () => builderPages.map(({ id, title, slug, status }) => ({ id, title, slug, status })),
    [builderPages],
  );

  if (status === "loading")
    return <p className="text-sm text-slate-600">Loading session...</p>;

  // The dedicated Build route must never flash the legacy page-list workspace
  // while its initial page selection is being resolved. Keep the route in its
  // immersive shell until the homepage/page editor is ready.
  if (
    startInBuilder &&
    (loadingRows || (!editing && !showStorefrontHome && !newPageDialogOpen))
  ) {
    return (
      <div className="flex min-h-full min-w-full items-center justify-center bg-slate-100 text-sm text-slate-500">
        Loading visual builder…
      </div>
    );
  }

  if (showStorefrontHome) {
    return (
      <CmsHomeWorkspace
        startInBuilder={startInBuilder}
        onBuilderClose={onBuilderClose}
        onClose={() => setShowStorefrontHome(false)}
        onNewPage={openNewPage}
        onMakeStorefrontEditable={(page) => void makeStorefrontPageEditable(page)}
        pages={builderPages}
        onSelectPage={(id) => {
          if (id === "home") return;
          const page = rows.find((item) => item.id === id);
          if (page) {
            setShowStorefrontHome(false);
            openPage(page);
          }
        }}
        newPageDialog={newPageDialog}
      />
    );
  }

  if (editing) {
    return (
      <CmsEditingWorkspace
        editing={editing}
        setEditing={setEditing}
        canWrite={canWrite}
        securePreview={securePreview}
        blocksJson={blocksJson}
        setBlocksJson={setBlocksJson}
        showBlocksAdvancedJson={showBlocksAdvancedJson}
        setShowBlocksAdvancedJson={setShowBlocksAdvancedJson}
        jsonLdText={jsonLdText}
        setJsonLdText={setJsonLdText}
        slugWhenOpened={slugWhenOpened}
        redirectMessage={redirectMessage}
        saveError={saveError}
        onCreateSlugRedirect={() => void createSlugRedirect()}
        onRemove={() => void remove()}
        onClose={() => {
          if (onBuilderClose) onBuilderClose();
          else setEditing(null);
        }}
        onSave={(currentBlocks) => void save(currentBlocks)}
        onPublish={(currentBlocks) => void save(currentBlocks, "published")}
        onSelectPage={(id) => {
          if (id === "home") {
            setEditing(null);
            setShowStorefrontHome(true);
            return;
          }
          const page = rows.find((item) => item.id === id);
          if (page) openPage(page);
        }}
        onNewPage={openNewPage}
        onDuplicatePage={(id) => void duplicatePage(id)}
        onPreviewPage={(page) => void previewPage(page)}
        onMakeStorefrontEditable={(page) => void makeStorefrontPageEditable(page)}
        onDeletePage={(id) => void deletePage(id)}
        pages={builderPageOptions}
        newPageDialog={newPageDialog}
        onChange={(next) => {
          latestBlocksRef.current = next;
          setEditing((current) => current ? { ...current, blocks: next } : current);
        }}
        onMutation={(mutation) => {
          mutationsRef.current = [...mutationsRef.current, mutation];
        }}
      />
    );
  }

  return (
    <CmsPageListWorkspace
      rows={rows}
      loadingRows={loadingRows}
      loadError={loadError}
      onNewPage={openNewPage}
      onOpenHomepage={() => setShowStorefrontHome(true)}
      onOpenPage={openPage}
      newPageDialog={newPageDialog}
    />
  );
}
