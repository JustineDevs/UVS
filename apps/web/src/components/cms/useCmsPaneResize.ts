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

type PaneResizeGeometry = {
  pane: ResizablePane;
  clientX: number;
  boundsLeft: number;
  boundsRight: number;
  surfaceWidth: number;
  leftPaneWidth: number;
  rightPaneWidth: number;
};

export function cmsPaneResizeWidth({
  pane,
  clientX,
  boundsLeft,
  boundsRight,
  surfaceWidth,
  leftPaneWidth,
  rightPaneWidth,
}: PaneResizeGeometry) {
  const minimumCanvasWidth = 320;
  if (pane === "left") {
    const nextWidth = clientX - boundsLeft - 40;
    const maximum = Math.max(
      220,
      surfaceWidth - rightPaneWidth - minimumCanvasWidth - 40,
    );
    return Math.min(Math.max(nextWidth, 220), Math.min(maximum, 460));
  }

  const nextWidth = boundsRight - clientX;
  const maximum = Math.max(
    260,
    surfaceWidth - leftPaneWidth - minimumCanvasWidth - 40,
  );
  return Math.min(Math.max(nextWidth, 260), Math.min(maximum, 480));
}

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
      const width = cmsPaneResizeWidth({
        pane: resizingPane,
        clientX: event.clientX,
        boundsLeft: bounds.left,
        boundsRight: bounds.right,
        surfaceWidth: bounds.width,
        leftPaneWidth: leftPaneWidthRef.current,
        rightPaneWidth: rightPaneWidthRef.current,
      });
      if (resizingPane === "left") setLeftPaneWidth(width);
      else setRightPaneWidth(width);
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
