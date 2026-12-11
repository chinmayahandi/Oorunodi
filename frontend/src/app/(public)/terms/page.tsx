import type { Metadata } from "next";
import { Info } from "lucide-react";

import { Container } from "@/components/common/Container";
import { SectionHeading } from "@/components/common/SectionHeading";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Terms & Conditions (Initial Draft) — OoruNodi",
  description:
    "Initial platform terms and conditions draft governing use of the OoruNodi Karnataka tourism portal and business listings.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-6">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "Terms & Conditions" },
          ]}
        />
        <SectionHeading
          eyebrow="Platform Governance"
          title="Terms & Conditions"
          description="Initial Platform Policy Draft — Version 0.3 (Phase 3)"
        />

        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-coastal/30 bg-coastal/5 p-4 text-sm text-ink"
        >
          <Info className="mt-0.5 size-5 shrink-0 text-coastal" />
          <div className="space-y-1">
            <p className="font-bold">Initial Platform Policy Draft</p>
            <p className="text-secondary-ink">
              These terms represent an initial development policy draft for OoruNodi Phase 3.
              Booking, cancellation, refund, and payment terms will be finalized alongside Phase 7
              implementation.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>1. Informational Public Discovery (Phase 3)</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-secondary-ink">
              Destination overviews, historical notes, and event summaries are curated for public
              discovery across Karnataka. Unverified hours, entry fees, or festival dates are marked
              as unavailable or Dates TBA rather than estimated.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>2. Local Business Accounts & Verification</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-secondary-ink">
              Creating a business owner account does not imply public endorsement or verification.
              Public listing requires administrator verification review and compliance with honest
              service representation.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>3. Booking & Payments Scope</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-secondary-ink">
              Online reservations, payment processing, and QR ticketing are not active in Phase 3
              and will be governed by updated booking terms upon Phase 7 release.
            </CardContent>
          </Card>
        </div>
      </Container>
    </div>
  );
}
