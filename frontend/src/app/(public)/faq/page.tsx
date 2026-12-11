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
    "Answers about exploring Karnataka on OoruNodi, verified local businesses, district guides, and traveler reservations.",
  alternates: { canonical: "/faq" },
};

const FAQ_ITEMS = [
  {
    q: "What is OoruNodi?",
    a: "OoruNodi is a Smart Local Tourism Business Portal dedicated to Karnataka, India. It helps travelers discover authentic destinations, regional heritage, and verified local tourism providers across eight experience categories.",
  },
  {
    q: "Why do some categories show fewer local businesses right now?",
    a: "OoruNodi publishes only businesses that have completed identity and service verification checks. Unverified or pending partner accounts never appear in public listings or search results.",
  },
  {
    q: "Why is Hampi listed inside Vijayanagara district?",
    a: "Following Karnataka's official administrative boundaries, Hampi is located within Vijayanagara district (headquartered at Hosapete). OoruNodi preserves accurate district hierarchies across all 31 Karnataka districts.",
  },
  {
    q: "Can I book a homestay, guide, or event ticket online today?",
    a: "Direct online reservations and digital ticketing are launching soon. Today you can explore destinations, regional culture, event schedules, and verified provider previews.",
  },
  {
    q: "How can local tourism business owners join OoruNodi?",
    a: "Homestay hosts, local guides, artisans, food providers, transport operators, and rural tourism hosts can sign up through List Your Business. After verifying your email address, you can access your business portal and onboarding status.",
  },
  {
    q: "Why are some festival dates shown as Dates TBA?",
    a: "OoruNodi only displays confirmed dates when official schedules are published. Recurring annual festivals awaiting official calendar dates are transparently marked as Dates TBA.",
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
            description="Helpful answers on exploring Karnataka destinations, understanding business verification, and partnering with OoruNodi."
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
            Still have a question about Karnataka destinations or listing your business?
          </p>
          <Button variant="primary" asChild>
            <Link href="/contact">Contact OoruNodi</Link>
          </Button>
        </div>
      </Container>
    </div>
  );
}
