import type { Metadata } from "next";
import { Info } from "lucide-react";

import { Container } from "@/components/common/Container";
import { SectionHeading } from "@/components/common/SectionHeading";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Terms & Conditions — OoruNodi",
  description:
    "Terms governing traveler and local business partner use of the OoruNodi Karnataka tourism portal.",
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
          eyebrow="Platform Terms"
          title="Terms & Conditions"
          description="Guidelines for travelers and local tourism businesses using OoruNodi."
        />

        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-coastal/30 bg-coastal/5 p-4 text-sm text-ink"
        >
          <Info className="mt-0.5 size-5 shrink-0 text-coastal" />
          <div className="space-y-1">
            <p className="font-bold">Platform Guidelines</p>
            <p className="text-secondary-ink">
              By browsing or creating an account on OoruNodi, you agree to use destination guides
              and partner listings responsibly and accurately.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>1. Tourism Discovery &amp; Travel Information</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-secondary-ink">
              Destination overviews, historical notes, and event summaries are curated to help you
              plan visits across Karnataka. Where official schedules or hours vary seasonally,
              visitors should verify local timings ahead of travel.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>2. Partner Accounts &amp; Verification</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-secondary-ink">
              Creating a business owner account does not automatically verify or publish a business.
              Public listing requires administrator verification approval and accurate service
              descriptions and pricing.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>3. Reservations &amp; Booking Terms</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-secondary-ink">
              Direct online bookings, cancellation policies, and payment terms will apply once
              online reservations launch on OoruNodi.
            </CardContent>
          </Card>
        </div>
      </Container>
    </div>
  );
}
