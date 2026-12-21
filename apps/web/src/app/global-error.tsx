"use client";

import "./globals.css";
import { HttpErrorPage } from "@/components/HttpErrorPage";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  console.error(error);

  return (
    <html lang="en">
      <body className="min-h-[100dvh] min-w-0 overflow-x-hidden bg-surface text-on-surface font-body antialiased supports-[height:100dvh]:min-h-dvh">
        <HttpErrorPage
          code={500}
          title="Something went wrong"
          description="A critical error occurred. Try again or return to the home page."
          onRetry={reset}
          compact
        />
      </body>
    </html>
  );
}
