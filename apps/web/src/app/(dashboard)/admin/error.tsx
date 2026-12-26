"use client";

import { useEffect } from "react";
import { HttpErrorPage } from "@/components/HttpErrorPage";

export default function AdminDashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[admin-dashboard]", error);
  }, [error]);

  return (
    <HttpErrorPage
      code={500}
      title="Admin workspace unavailable"
      description="We could not load this workspace. Try again or return to the store."
      onRetry={reset}
    />
  );
}
