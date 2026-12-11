import type { Metadata } from "next";
import { Info } from "lucide-react";

import { Container } from "@/components/common/Container";
import { SectionHeading } from "@/components/common/SectionHeading";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Privacy Policy — OoruNodi",
  description:
    "How OoruNodi protects traveler accounts, contact inquiries, and private business verification documents.",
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
          eyebrow="Trust & Privacy"
          title="Privacy Policy"
          description="How OoruNodi handles personal account data, public listings, and partner verification records."
        />

        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-coastal/30 bg-coastal/5 p-4 text-sm text-ink"
        >
          <Info className="mt-0.5 size-5 shrink-0 text-coastal" />
          <div className="space-y-1">
            <p className="font-bold">Platform Policy Notice</p>
            <p className="text-secondary-ink">
              OoruNodi collects only the information needed to operate verified traveler and local
              tourism partner accounts securely.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>1. Account &amp; Authentication Information</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-secondary-ink">
              When you sign up as a traveler or local business partner, we store your name, email
              address, optional contact phone number, and account verification status so you can
              access your portal securely. Passwords are encrypted and never readable by staff.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>2. Public Listings vs. Private Verification Documents</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-secondary-ink">
              Only verified and published business profiles appear in public directories and search.
              Business registration and identity verification documents are stored privately with
              strict access controls and are never published on public pages.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>3. Contact &amp; Support Inquiries</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-secondary-ink">
              Messages submitted through the Contact Us page are stored securely so our support
              team can respond to your inquiry and are not shared with unrelated third parties.
            </CardContent>
          </Card>
        </div>
      </Container>
    </div>
  );
}
