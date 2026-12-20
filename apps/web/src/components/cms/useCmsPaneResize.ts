import { useEffect, useRef } from "react";

type ResizablePane = "left" | "right";

type UseCmsPaneResizeOptions = {
  resizingPane: ResizablePane | null;
  setResizingPane: (_pane: ResizablePane | null) => void;
  surfaceRef: React.RefObject<HTMLDivElement | null>;
  leftPaneWidth: number;
  rightPaneWidth: number;
  setLeftPaneWidth: (_width: number) => void;
  setRightPaneWidth: (_width: number) => void;
};

/**
 * Keeps the global drag listeners stable while a CMS pane is being resized.
 * Widths are read from refs so pointermove does not recreate the listeners on
 * every state update.
 */
export function useCmsPaneResize({
  resizingPane,
  setResizingPane,
  surfaceRef,
  leftPaneWidth,
  rightPaneWidth,
  setLeftPaneWidth,
  setRightPaneWidth,
}: UseCmsPaneResizeOptions) {
  const leftPaneWidthRef = useRef(leftPaneWidth);
  const rightPaneWidthRef = useRef(rightPaneWidth);

  useEffect(() => {
    leftPaneWidthRef.current = leftPaneWidth;
  }, [leftPaneWidth]);

  useEffect(() => {
    rightPaneWidthRef.current = rightPaneWidth;
  }, [rightPaneWidth]);

  useEffect(() => {
    if (!resizingPane) return;

    const onPointerMove = (event: PointerEvent) => {
      const surface = surfaceRef.current;
      if (!surface) return;
      const bounds = surface.getBoundingClientRect();
      const minimumCanvasWidth = 320;

      if (resizingPane === "left") {
        const nextWidth = event.clientX - bounds.left - 40;
        const maximum = Math.max(
          220,
          bounds.width - rightPaneWidthRef.current - minimumCanvasWidth - 40,
        );
        setLeftPaneWidth(
          Math.min(Math.max(nextWidth, 220), Math.min(maximum, 460)),
        );
      } else {
        const nextWidth = bounds.right - event.clientX;
        const maximum = Math.max(
          260,
          bounds.width - leftPaneWidthRef.current - minimumCanvasWidth - 40,
        );
        setRightPaneWidth(
          Math.min(Math.max(nextWidth, 260), Math.min(maximum, 480)),
        );
      }
    };
    const stopResizing = () => setResizingPane(null);

    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", stopResizing);
    document.body.classList.add("select-none");
    return () => {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", stopResizing);
      document.body.classList.remove("select-none");
    };
  }, [resizingPane, setLeftPaneWidth, setResizingPane, setRightPaneWidth, surfaceRef]);
}
