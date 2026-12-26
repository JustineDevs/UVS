import { useEffect, useRef } from "react";

export type CmsKeyboardShortcutsOptions = {
  hasSelection: boolean;
  onClearSelection: () => void;
  onToggleFullscreen: () => void;
  onUndo: () => boolean;
  onRedo: () => boolean;
  onOpenLayers: () => void;
  onOpenCode: () => void;
  onNewPage?: () => void;
  onSave?: () => void;
  onOpenSections: () => void;
};

/**
 * Keeps the editor's global keyboard listener mounted once while still
 * invoking the latest editor actions. This avoids re-subscribing on every
 * canvas/history render without changing shortcut semantics.
 */
export function useCmsKeyboardShortcuts(options: CmsKeyboardShortcutsOptions) {
  const latestOptions = useRef(options);

  useEffect(() => {
    latestOptions.current = options;
  }, [options]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const current = latestOptions.current;
      if (event.key === "Escape" && current.hasSelection) {
        event.preventDefault();
        current.onClearSelection();
        return;
      }
      if (event.key === "F11") {
        event.preventDefault();
        current.onToggleFullscreen();
        return;
      }
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) {
        if (current.onUndo()) event.preventDefault();
      } else if (key === "y" && event.shiftKey) {
        if (current.onRedo()) event.preventDefault();
      } else if (key === "l" && event.shiftKey) {
        event.preventDefault();
        current.onOpenLayers();
      } else if (key === "e" && !event.shiftKey) {
        event.preventDefault();
        current.onOpenCode();
      } else if (key === "p" && event.shiftKey) {
        event.preventDefault();
        current.onNewPage?.();
      } else if (key === "s" && !event.shiftKey) {
        event.preventDefault();
        current.onSave?.();
      } else if (key === "s" && event.shiftKey) {
        event.preventDefault();
        current.onOpenSections();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
