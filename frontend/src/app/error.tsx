"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RefreshCw } from "lucide-react";

import { OoruNodiBrand } from "@/components/branding/OoruNodiBrand";
import { Container } from "@/components/common/Container";
import { Button } from "@/components/ui/button";
import { devLogger } from "@/utils/logger";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    devLogger.error("Unhandled UI boundary error", {
      name: error.name,
      digest: error.digest,
    });
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-cream py-16">
      <Container size="narrow" className="flex flex-col items-center text-center">
        <OoruNodiBrand size="md" showKannada />
        <div className="mt-8 w-full max-w-lg rounded-2xl border border-border bg-white p-8 ooru-card-elevated">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-cultural/10 text-cultural">
            <AlertTriangle className="size-7" />
          </div>
          <h1 className="font-display mt-5 text-2xl font-bold text-ink">
            Something went wrong
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-secondary-ink">
            OoruNodi encountered an unexpected issue while rendering this page. You can retry the
            action or return to the main portal.
          </p>
          {error.digest && (
            <p className="mt-3 font-mono text-xs text-secondary-ink">
              Reference ID: {error.digest}
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button variant="primary" onClick={reset}>
              <RefreshCw className="size-4" />
              Try again
            </Button>
            <Button variant="secondary" asChild>
              <Link href="/">
                <Home className="size-4" />
                Return Home
              </Link>
            </Button>
          </div>
        </div>
      </Container>
    </div>
  );
}
