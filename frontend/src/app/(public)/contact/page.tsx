import type { Metadata } from "next";
import Link from "next/link";
import { Building2, HelpCircle, ShieldCheck } from "lucide-react";

import { Container } from "@/components/common/Container";
import { SectionHeading } from "@/components/common/SectionHeading";
import { ContactInquiryForm } from "@/components/public/ContactInquiryForm";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Contact OoruNodi",
  description:
    "Send a question or feedback to the OoruNodi Smart Local Tourism Business Portal team using our verified public inquiry form.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-8">
        <div className="space-y-4">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Contact Us" },
            ]}
          />
          <SectionHeading
            eyebrow="Get In Touch"
            title="Contact OoruNodi"
            titleKn="ನಮ್ಮನ್ನು ಸಂಪರ್ಕಿಸಿ"
            description="Have a question about Karnataka destination records, bilingual content, or upcoming business verification? Submit your inquiry below."
          />
        </div>

        <div className="grid gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <ContactInquiryForm />
          </div>

          <aside className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Portal Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm text-secondary-ink">
                <div className="flex items-start gap-2.5">
                  <Building2 className="mt-0.5 size-4 shrink-0 text-forest" />
                  <div>
                    <p className="font-semibold text-ink">Project Scope</p>
                    <p>OoruNodi — Smart Local Tourism Business Portal (Karnataka, India)</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-coastal" />
                  <div>
                    <p className="font-semibold text-ink">Business Verification</p>
                    <p>
                      Do not send sensitive identity documents via contact messages. Document
                      uploads occur only inside authenticated onboarding portals starting Phase 4.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <HelpCircle className="mt-0.5 size-4 shrink-0 text-sunset" />
                  <div>
                    <p className="font-semibold text-ink">Quick Answers</p>
                    <p>
                      Visit our{" "}
                      <Link href="/faq" className="font-semibold text-forest hover:underline">
                        Frequently Asked Questions
                      </Link>{" "}
                      before submitting an inquiry.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </aside>
        </div>
      </Container>
    </div>
  );
}
