import Link from "next/link";
import { Compass, Home } from "lucide-react";

import { OoruNodiBrand } from "@/components/branding/OoruNodiBrand";
import { Container } from "@/components/common/Container";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-cream py-16">
      <Container size="narrow" className="flex flex-col items-center text-center">
        <OoruNodiBrand size="md" showKannada />
        <div className="mt-8 w-full max-w-lg rounded-2xl border border-border bg-white p-8 sm:p-10 ooru-card-elevated">
          <Badge variant="gold">404 — Route Not Found</Badge>
          <div className="mx-auto mt-5 flex size-14 items-center justify-center rounded-2xl bg-forest/10 text-forest">
            <Compass className="size-7" />
          </div>
          <h1 className="font-display mt-4 text-3xl font-bold text-ink">
            This trail isn&apos;t mapped yet
          </h1>
          <p lang="kn" className="font-kannada mt-1 text-sm font-semibold text-forest">
            ಈ ಪುಟ ಲಭ್ಯವಿಲ್ಲ — ದಯವಿಟ್ಟು ಮುಖಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ
          </p>
          <p className="mt-3 text-sm leading-relaxed text-secondary-ink">
            The page you requested does not exist or belongs to an upcoming OoruNodi phase. Return
            to the portal home to explore available foundation modules.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button variant="primary" asChild>
              <Link href="/">
                <Home className="size-4" />
                Back to OoruNodi Home
              </Link>
            </Button>
            <Button variant="secondary" asChild>
              <Link href="/design-system">View Design System</Link>
            </Button>
          </div>
        </div>
      </Container>
    </div>
  );
}
