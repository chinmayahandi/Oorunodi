import type { Metadata } from "next";
import Link from "next/link";
import { Compass, Layers, MapPin, ShieldCheck } from "lucide-react";

import { Container } from "@/components/common/Container";
import { SectionHeading } from "@/components/common/SectionHeading";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "About OoruNodi — Smart Local Tourism Business Portal",
  description:
    "Learn about OoruNodi (ಊರು ನೋಡಿ), a Karnataka-focused Smart Local Tourism Business Portal developed by Chinmaya Handi to connect travelers with verified regional businesses.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-10">
        <div className="space-y-4">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "About Us" },
            ]}
          />
          <SectionHeading
            eyebrow="Smart Local Tourism Business Portal"
            title="About OoruNodi (ಊರು ನೋಡಿ)"
            titleKn="ನಮ್ಮ ಬಗ್ಗೆ — ಊರು ನೋಡಿ"
            description="Explore Local. Discover More. OoruNodi is built to spotlight authentic Karnataka destinations, regional culture, and verified local tourism entrepreneurs."
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Platform Vision & Karnataka Pilot</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm leading-relaxed text-secondary-ink">
              <p>
                <strong className="text-ink">OoruNodi</strong> (&ldquo;See the Town / Explore Local&rdquo; in Kannada)
                connects travelers with authentic regional stays, local guides, cultural artisans,
                traditional cuisine, adventure experiences, transport operators, handicrafts, and
                rural tourism hosts across Karnataka.
              </p>
              <p>
                Developed by <strong className="text-ink">Chinmaya Handi</strong> as an approved
                academic software engineering project, the platform follows a strict trust-first
                architecture: business owners register separately, submit verification documents into
                private authenticated storage, and only administrator-approved businesses appear in
                public listings.
              </p>
              <p>
                Our Phase 3 pilot prioritizes <strong className="text-ink">Mysuru</strong>,{" "}
                <strong className="text-ink">Vijayanagara (Hampi)</strong>, and{" "}
                <strong className="text-ink">Kodagu</strong> while cataloguing all 31 official
                districts of Karnataka in both English and Kannada.
              </p>
            </CardContent>
          </Card>

          <Card className="border-forest/25 bg-forest/5">
            <CardHeader>
              <Badge variant="forest" className="w-fit">
                Project Status: Phase 3
              </Badge>
              <CardTitle className="mt-2">Platform Roadmap</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs leading-relaxed text-secondary-ink">
              <p>
                <strong className="text-ink">Phase 1 & 2 (Completed):</strong> Design system, FastAPI
                architecture, Supabase PostgreSQL, RBAC, RLS, and private Cloudinary document
                storage.
              </p>
              <p>
                <strong className="text-ink">Phase 3 (Current):</strong> Complete public Karnataka
                tourism portal, 8 service categories, global search, and interactive maps.
              </p>
              <p>
                <strong className="text-ink">Upcoming Phases (4–8):</strong> Business verification
                workflows, service publishing, tourist bookings & Razorpay payments, QR tickets, and
                AI itinerary assistance.
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: MapPin,
              title: "31 Official Districts",
              body: "Structured Karnataka geographical hierarchy from state to district, taluk, locality, and destination.",
            },
            {
              icon: Layers,
              title: "8 Tourism Categories",
              body: "Accommodation, Tourist Guides, Cultural Activities, Local Food, Adventure, Transport, Handicrafts, and Rural Tourism.",
            },
            {
              icon: ShieldCheck,
              title: "Verified Trust Model",
              body: "Zero unverified listings in public search, backed by PostgreSQL Row Level Security.",
            },
            {
              icon: Compass,
              title: "Bilingual Foundation",
              body: "English and Kannada typography and content fallback across navigation, districts, and heritage notes.",
            },
          ].map((item) => (
            <Card key={item.title}>
              <CardContent className="space-y-2 p-5">
                <item.icon className="size-5 text-forest" />
                <h2 className="text-base font-bold text-ink">{item.title}</h2>
                <p className="text-xs leading-relaxed text-secondary-ink">{item.body}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="flex flex-wrap gap-3">
          <Button variant="primary" asChild>
            <Link href="/explore">Explore Karnataka</Link>
          </Button>
          <Button variant="secondary" asChild>
            <Link href="/register/business">Register Your Business</Link>
          </Button>
          <Button variant="ghost" asChild>
            <Link href="/contact">Contact Us</Link>
          </Button>
        </div>
      </Container>
    </div>
  );
}
