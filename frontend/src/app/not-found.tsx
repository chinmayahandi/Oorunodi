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
        <OoruNodiBrand size="md" />
        <div className="mt-8 w-full max-w-lg rounded-2xl border border-border bg-white p-8 sm:p-10 ooru-card-elevated">
          <Badge variant="gold">404 — Page Not Found</Badge>
          <div className="mx-auto mt-5 flex size-14 items-center justify-center rounded-2xl bg-forest/10 text-forest">
            <Compass className="size-7" />
          </div>
          <h1 className="font-display mt-4 text-3xl font-bold text-ink">
            We couldn&apos;t find that page
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-secondary-ink">
            The destination, listing, or page you requested is unavailable or may have moved.
            Return home or explore Karnataka destinations and local experiences.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button variant="primary" asChild>
              <Link href="/">
                <Home className="size-4" />
                Back to Home
              </Link>
            </Button>
            <Button variant="secondary" asChild>
              <Link href="/destinations">Explore Destinations</Link>
            </Button>
          </div>
        </div>
      </Container>
    </div>
  );
}
