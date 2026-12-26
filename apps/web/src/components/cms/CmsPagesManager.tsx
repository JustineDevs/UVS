"use client";

import { useSession } from "@/lib/auth-client";
import { useSearchParams } from "next/navigation";
import {
  staffHasPermission,
  type CmsBlock,
  type CmsMutationRecord,
} from "@universal-music-store/platform-data";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type SetStateAction,
} from "react";
import { CmsNewPageDialog } from "./CmsNewPageDialog";
import { useCmsSecurePreview } from "./useCmsSecurePreview";
import { useCmsPageRows, type CmsPageRow } from "./useCmsPageRows";
import { useCmsPageActions } from "./useCmsPageActions";
import { CmsPagesManagerContent } from "./CmsPagesManagerContent";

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
  const editingDraft = useMemo(() => {
    const key = editing
      ? `${editing.id || "new"}:${JSON.stringify(editing.blocks ?? [])}:${JSON.stringify(editing.json_ld ?? null)}`
      : "none";
    return {
      key,
      blocksJson: editing
        ? JSON.stringify(editing.blocks ?? [], null, 2)
        : "[]",
      jsonLdText: editing?.json_ld == null
        ? ""
        : JSON.stringify(editing.json_ld, null, 2),
    };
  }, [editing]);
  const [draftState, setDraftState] = useState<{
    key: string;
    blocksJson: string;
    jsonLdText: string;
    showBlocksAdvancedJson: boolean;
  } | null>(null);
  const draft = draftState?.key === editingDraft.key
    ? draftState
    : { ...editingDraft, showBlocksAdvancedJson: false };
  const updateDraft = useCallback(
    <K extends keyof Omit<typeof draft, "key">>(
      field: K,
      value: SetStateAction<(typeof draft)[K]>,
    ) => {
      setDraftState((current) => {
        const base = current?.key === editingDraft.key
          ? current
          : { ...editingDraft, showBlocksAdvancedJson: false };
        const nextValue = typeof value === "function"
          ? (value as (_previous: (typeof draft)[K]) => (typeof draft)[K])(base[field])
          : value;
        return { ...base, [field]: nextValue };
      });
    },
    [editingDraft],
  );
  const blocksJson = draft.blocksJson;
  const jsonLdText = draft.jsonLdText;
  const showBlocksAdvancedJson = draft.showBlocksAdvancedJson;
  const setBlocksJson = useCallback(
    (value: SetStateAction<string>) => updateDraft("blocksJson", value),
    [updateDraft],
  );
  const setJsonLdText = useCallback(
    (value: SetStateAction<string>) => updateDraft("jsonLdText", value),
    [updateDraft],
  );
  const setShowBlocksAdvancedJson = useCallback(
    (value: SetStateAction<boolean>) => updateDraft("showBlocksAdvancedJson", value),
    [updateDraft],
  );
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
  const openPageForEffect = useEffectEvent(openPage);

  useEffect(() => {
    if (section === "home") {
      setShowStorefrontHome(true);
      return;
    }
    if (!startInBuilder || editing || loadingRows || newPageDialogOpen) return;
    const homepage = rows.find((page) => {
      const slug = page.slug.trim().toLowerCase();
      return slug === "home" || slug === "/";
    });
    if (homepage) openPageForEffect(homepage);
    else setShowStorefrontHome(true);
  }, [editing, loadingRows, newPageDialogOpen, rows, section, startInBuilder]);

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

  return (
    <CmsPagesManagerContent
      status={status}
      startInBuilder={startInBuilder}
      onBuilderClose={onBuilderClose}
      canWrite={canWrite}
      loadingRows={loadingRows}
      editing={editing}
      setEditing={setEditing}
      showStorefrontHome={showStorefrontHome}
      newPageDialogOpen={newPageDialogOpen}
      builderPages={builderPages}
      builderPageOptions={builderPageOptions}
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
      loadError={loadError}
      rows={rows}
      newPageDialog={newPageDialog}
      onCloseHome={() => setShowStorefrontHome(false)}
      onNewPage={openNewPage}
      onMakeStorefrontEditable={(page) => void makeStorefrontPageEditable(page)}
      onSelectHomePage={(id) => {
        if (id === "home") return;
        const page = rows.find((item) => item.id === id);
        if (page) {
          setShowStorefrontHome(false);
          openPage(page);
        }
      }}
      onCreateSlugRedirect={() => void createSlugRedirect()}
      onRemove={() => void remove()}
      onCloseEditing={() => {
        if (onBuilderClose) onBuilderClose();
        else setEditing(null);
      }}
      onSave={(currentBlocks) => void save(currentBlocks)}
      onPublish={(currentBlocks) => void save(currentBlocks, "published")}
      onSelectEditingPage={(id) => {
        if (id === "home") {
          setEditing(null);
          setShowStorefrontHome(true);
          return;
        }
        const page = rows.find((item) => item.id === id);
        if (page) openPage(page);
      }}
      onDuplicatePage={(id) => void duplicatePage(id)}
      onPreviewPage={(page) => void previewPage(page)}
      onDeletePage={(id) => void deletePage(id)}
      onBlocksChange={(next) => {
        latestBlocksRef.current = next;
        setEditing((current) => current ? { ...current, blocks: next } : current);
      }}
      onMutation={(mutation) => {
        mutationsRef.current = [...mutationsRef.current, mutation];
      }}
      onOpenHomepage={() => setShowStorefrontHome(true)}
      onOpenPage={openPage}
    />
  );
}
