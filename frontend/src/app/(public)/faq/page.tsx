import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/common/Container";
import { SectionHeading } from "@/components/common/SectionHeading";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Frequently Asked Questions — OoruNodi",
  description:
    "Answers about exploring Karnataka on OoruNodi, business verification status, Kannada language support, and upcoming booking phases.",
  alternates: { canonical: "/faq" },
};

const FAQ_ITEMS = [
  {
    q: "What is OoruNodi (ಊರು ನೋಡಿ)?",
    a: "OoruNodi is a Smart Local Tourism Business Portal focused on Karnataka, India. It helps visitors discover destinations, regional heritage, and verified local tourism providers across eight service categories.",
  },
  {
    q: "Why do I see fewer or zero local businesses in a category right now?",
    a: "OoruNodi strictly publishes only businesses that have completed verification, approval, and publication checks. Unverified or onboarding-pending accounts are never shown in public search or listings. Business verification workflows roll out in Phase 4 and service publishing in Phase 5.",
  },
  {
    q: "Why is Hampi listed inside Vijayanagara district?",
    a: "Following Karnataka's official administrative boundaries, Hampi lies within Vijayanagara district (created in 2021). OoruNodi maintains accurate district hierarchy rather than listing Hampi as a separate district.",
  },
  {
    q: "Can I book a homestay, guide, or event ticket right now?",
    a: "No. Online availability holds, booking confirmations, Razorpay payments, and QR tickets belong to Phase 7. In Phase 3, you can explore destinations, cultural guides, and published service previews.",
  },
  {
    q: "How do local tourism owners join OoruNodi?",
    a: "Homestay hosts, local guides, artisans, food providers, transport operators, and rural tourism organizers can create a Business Owner account via Register Your Business. After verifying email, they see their onboarding-ready dashboard.",
  },
  {
    q: "Does OoruNodi support Kannada language?",
    a: "Yes. Use the EN / ಕನ್ನಡ selector in the navigation bar to switch key labels and display Kannada names and descriptions wherever curated Kannada content is available, with clean English fallback otherwise.",
  },
];

export default function FaqPage() {
  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-8">
        <div className="space-y-4">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "FAQ" },
            ]}
          />
          <SectionHeading
            eyebrow="Help Center"
            title="Frequently Asked Questions"
            titleKn="ಸಾಮಾನ್ಯ ಪ್ರಶ್ನೆಗಳು"
            description="Clear answers on how OoruNodi verifies local businesses, manages Karnataka geographical data, and schedules upcoming booking features."
          />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {FAQ_ITEMS.map((item) => (
            <Card key={item.q}>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">{item.q}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm leading-relaxed text-secondary-ink">
                {item.a}
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-white p-6">
          <p className="flex-1 text-sm text-secondary-ink">
            Still have a question about Karnataka destinations or business onboarding?
          </p>
          <Button variant="primary" asChild>
            <Link href="/contact">Contact OoruNodi</Link>
          </Button>
        </div>
      </Container>
    </div>
  );
}
