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
    "Send a travel question, destination correction, or partner inquiry to the OoruNodi team.",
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
            eyebrow="Support & Inquiries"
            title="Contact OoruNodi"
            description="Have a question about Karnataka destinations, verified listings, or partner onboarding? Send our team a message below."
          />
        </div>

        <div className="grid gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <ContactInquiryForm />
          </div>

          <aside className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Support Guidelines</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm text-secondary-ink">
                <div className="flex items-start gap-2.5">
                  <Building2 className="mt-0.5 size-4 shrink-0 text-forest" />
                  <div>
                    <p className="font-semibold text-ink">Service Region</p>
                    <p>OoruNodi — Smart Local Tourism Business Portal (Karnataka, India)</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-coastal" />
                  <div>
                    <p className="font-semibold text-ink">Partner Verification</p>
                    <p>
                      Please do not share sensitive identity documents through contact messages.
                      Verification documents are uploaded only inside your secure business portal.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <HelpCircle className="mt-0.5 size-4 shrink-0 text-sunset" />
                  <div>
                    <p className="font-semibold text-ink">Quick Answers</p>
                    <p>
                      Check our{" "}
                      <Link href="/faq" className="font-semibold text-forest hover:underline">
                        Frequently Asked Questions
                      </Link>{" "}
                      for answers about destinations, bookings, and partner accounts.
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
