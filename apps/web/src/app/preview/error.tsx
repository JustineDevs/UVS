"use client";

import { useEffect } from "react";
import { HttpErrorPage } from "@/components/HttpErrorPage";

export default function CmsPreviewError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[cms-preview-error]", error);
  }, [error]);

  return (
    <HttpErrorPage
      code={500}
      title="Preview could not be loaded"
      description="The draft preview is temporarily unavailable. Try again or return to the editor."
      onRetry={reset}
    />
  );
}
