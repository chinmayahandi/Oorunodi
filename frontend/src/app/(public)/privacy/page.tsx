import type { Metadata } from "next";
import { Info } from "lucide-react";

import { Container } from "@/components/common/Container";
import { SectionHeading } from "@/components/common/SectionHeading";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Privacy Policy (Initial Draft) — OoruNodi",
  description:
    "Initial platform privacy policy draft explaining how OoruNodi handles user accounts, inquiries, and private business verification documents.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPolicyPage() {
  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-6">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "Privacy Policy" },
          ]}
        />
        <SectionHeading
          eyebrow="Platform Governance"
          title="Privacy Policy"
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
              This document is an initial academic &amp; development platform draft describing
              OoruNodi&apos;s technical privacy architecture. Final institutional and legal review
              will be completed prior to production launch.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>1. Account & Authentication Data</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-secondary-ink">
              OoruNodi uses Supabase Authentication for user registration, email verification,
              password recovery, and JWT session tokens. Passwords are never stored in application
              tables or browser local storage.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>2. Public Tourism Listings vs. Private Documents</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-secondary-ink">
              Only verified, approved, and published business profiles and destination records appear
              in public pages and search. Private business verification documents are stored using
              authenticated access controls in Cloudinary and are never exposed via public URLs.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>3. Public Contact Inquiries</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-secondary-ink">
              Details submitted on the Contact Us page (name, email, subject, and message) are
              stored in PostgreSQL solely to respond to platform inquiries and are protected by
              Row Level Security.
            </CardContent>
          </Card>
        </div>
      </Container>
    </div>
  );
}
