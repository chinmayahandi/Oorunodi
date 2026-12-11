import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Calendar, Compass, LayoutDashboard, Map, ShieldCheck, Store } from "lucide-react";

import { BackendHealthCard } from "@/components/common/BackendHealthBadge";
import { Container } from "@/components/common/Container";
import { DestinationCard } from "@/components/common/DestinationCard";
import { SectionHeading } from "@/components/common/SectionHeading";
import { ServiceCategoryCard } from "@/components/common/ServiceCategoryCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BRANDING } from "@/constants/branding";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import type { DestinationTemplateData } from "@/types/tourism";

const SAMPLE_DESTINATIONS: readonly DestinationTemplateData[] = [
  {
    id: "hampi",
    name: "Hampi Heritage Circuit",
    nameKn: "ಹಂಪಿ ಪರಂಪರೆ",
    district: "Vijayanagara",
    region: "North Karnataka",
    category: "Heritage",
    summary:
      "UNESCO boulder landscapes, Vijayanagara stone temples, and local craft walks curated with certified regional guides.",
    highlights: ["Vittala Temple", "Coracle Ride", "Local Guides"],
    accentColor: "gold",
    isPreview: true,
  },
  {
    id: "gokarna-udupi",
    name: "Karavali Coastal Trail",
    nameKn: "ಕರಾವಳಿ ತೀರ",
    district: "Uttara Kannada & Udupi",
    region: "Coastal Karnataka",
    category: "Coastal & Food",
    summary:
      "Pristine beaches, lighthouse coves, Yakshagana theatre evenings, and authentic coastal culinary stops.",
    highlights: ["Coastal Homestays", "Yakshagana", "Udupi Cuisine"],
    accentColor: "coastal",
    isPreview: true,
  },
  {
    id: "kodagu-malnad",
    name: "Kodagu & Malnad Estates",
    nameKn: "ಕೊಡಗು ಮತ್ತು ಮಲೆನಾಡು",
    district: "Kodagu & Chikkamagaluru",
    region: "Western Ghats",
    category: "Rural & Eco",
    summary:
      "Shade-grown coffee plantations, misty hill homestays, and responsible rural tourism led by local families.",
    highlights: ["Estate Stays", "Nature Trails", "Local Coffee"],
    accentColor: "forest",
    isPreview: true,
  },
];

export default function HomePage() {
  return (
    <div className="space-y-16 pb-20 sm:space-y-20">
      {/* Hero Foundation Section */}
      <section className="border-b border-border/80 bg-gradient-to-b from-white to-cream pt-10 pb-14 sm:pt-14 sm:pb-18">
        <Container>
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="forest">Phase 1 Foundation</Badge>
                <Badge variant="gold">Karnataka, India</Badge>
              </div>

              <div className="space-y-3">
                <p lang="kn" className="font-kannada text-lg font-bold text-forest sm:text-xl">
                  {BRANDING.kannadaName} — ಕರ್ನಾಟಕ ಸ್ಥಳೀಯ ಪ್ರವಾಸೋದ್ಯಮ ಪೋರ್ಟಲ್
                </p>
                <h1 className="font-display text-3xl leading-[1.15] font-bold tracking-tight text-ink sm:text-5xl">
                  {BRANDING.name}: {BRANDING.tagline}
                </h1>
                <p className="max-w-2xl text-base leading-relaxed text-secondary-ink sm:text-lg">
                  {BRANDING.fullTitle} connecting travelers with verified homestays, heritage
                  storytellers, cultural performances, regional cuisine, and local artisans across
                  Karnataka.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" size="lg" asChild>
                  <Link href="#services-preview">
                    Explore 8 Service Categories
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <Button variant="secondary" size="lg" asChild>
                  <Link href="/design-system">Design System Showcase</Link>
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-3">
                <div className="rounded-xl border border-border bg-white p-3.5">
                  <p className="text-xs font-semibold text-secondary-ink">Service Pillars</p>
                  <p className="mt-0.5 text-xl font-bold text-ink">8 Categories</p>
                </div>
                <div className="rounded-xl border border-border bg-white p-3.5">
                  <p className="text-xs font-semibold text-secondary-ink">Portal Roles</p>
                  <p className="mt-0.5 text-xl font-bold text-ink">3 Dashboards</p>
                </div>
                <div className="col-span-2 rounded-xl border border-border bg-white p-3.5 sm:col-span-1">
                  <p className="text-xs font-semibold text-secondary-ink">Bilingual UI</p>
                  <p className="mt-0.5 text-xl font-bold text-ink">EN / ಕನ್ನಡ</p>
                </div>
              </div>
            </div>

            {/* Approved Karnataka Map Artwork (Undistorted, Zero Text Inside Artwork) */}
            <div className="flex justify-center lg:col-span-5">
              <div className="relative flex w-full max-w-[360px] flex-col items-center rounded-3xl border border-border bg-white p-6 ooru-card-elevated">
                <Image
                  src={BRANDING.logo.highResSrc}
                  alt={BRANDING.logo.alt}
                  width={310}
                  height={364}
                  priority
                  className="h-auto w-full max-w-[270px] object-contain"
                />
                <div className="mt-4 flex w-full items-center justify-between border-t border-border/70 pt-3.5">
                  <div>
                    <p className="text-sm font-bold text-ink">{BRANDING.name}</p>
                    <p lang="kn" className="font-kannada text-xs font-semibold text-forest">
                      {BRANDING.kannadaName}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-secondary-ink">
                    {BRANDING.tagline}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* Live Frontend -> FastAPI Backend Health Check */}
      <section aria-label="System connectivity status">
        <Container>
          <BackendHealthCard />
        </Container>
      </section>

      {/* 8 Tourism Service Categories */}
      <section id="services-preview" className="scroll-mt-24">
        <Container className="space-y-8">
          <SectionHeading
            eyebrow="Service Taxonomy"
            title="Eight Tourism Service Categories"
            titleKn="ಕರ್ನಾಟಕ ಪ್ರವಾಸೋದ್ಯಮದ ೮ ಪ್ರಮುಖ ಸೇವಾ ವಿಭಾಗಗಳು"
            description="Every OoruNodi local business listing and discovery workflow maps cleanly into these eight structured tourism categories."
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SERVICE_CATEGORIES.map((category) => (
              <ServiceCategoryCard key={category.id} category={category} />
            ))}
          </div>
        </Container>
      </section>

      {/* Explore Karnataka — Destination Card Templates */}
      <section id="explore-karnataka" className="scroll-mt-24">
        <Container className="space-y-8">
          <SectionHeading
            eyebrow="Destination Templates"
            title="Karnataka Regional Showcase Templates"
            titleKn="ಕರ್ನಾಟಕದ ಪ್ರಾದೇಶಿಕ ಪ್ರವಾಸಿ ತಾಣಗಳ ಮಾದರಿ ಕಾರ್ಡ್‌ಗಳು"
            description="Reusable destination card templates built on the OoruNodi design system. Live district directories connect in Phase 2."
          />

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {SAMPLE_DESTINATIONS.map((destination) => (
              <DestinationCard key={destination.id} destination={destination} />
            ))}
          </div>
        </Container>
      </section>

      {/* Dashboard Layout Foundations */}
      <section id="local-businesses" className="scroll-mt-24">
        <Container className="space-y-8">
          <SectionHeading
            eyebrow="Role Workspaces"
            title="Dashboard Layout Foundations"
            titleKn="ಪ್ರವಾಸಿಗರು, ಉದ್ಯಮಿಗಳು ಮತ್ತು ಆಡಳಿತ ಮಂಡಳಿ ವಿನ್ಯಾಸ"
            description="Inspect the responsive sidebar, header, breadcrumb, and navigation foundations prepared for Phase 2+ role-based portals."
          />

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <Card>
              <CardHeader>
                <div className="flex size-10 items-center justify-center rounded-xl bg-forest/10 text-forest">
                  <Compass className="size-5" />
                </div>
                <CardTitle className="mt-2">Tourist Dashboard</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-secondary-ink">
                  Layout shell for saved Karnataka destinations, bookings, and itinerary planning.
                </p>
                <Button variant="secondary" size="sm" asChild>
                  <Link href="/tourist">Open Tourist Shell</Link>
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex size-10 items-center justify-center rounded-xl bg-sunset/12 text-sunset">
                  <Store className="size-5" />
                </div>
                <CardTitle className="mt-2">Business Owner Dashboard</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-secondary-ink">
                  Layout shell for local hospitality listings, KYC readiness, and reservations.
                </p>
                <Button variant="secondary" size="sm" asChild>
                  <Link href="/business">Open Business Shell</Link>
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex size-10 items-center justify-center rounded-xl bg-coastal/12 text-coastal">
                  <ShieldCheck className="size-5" />
                </div>
                <CardTitle className="mt-2">Administrator Console</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-secondary-ink">
                  Layout shell for verification approvals, category governance, and system checks.
                </p>
                <Button variant="secondary" size="sm" asChild>
                  <Link href="/admin">Open Admin Shell</Link>
                </Button>
              </CardContent>
            </Card>
          </div>
        </Container>
      </section>

      {/* Upcoming Modules Summary */}
      <section id="culture-heritage" className="scroll-mt-24">
        <Container>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <Card id="events-preview" className="scroll-mt-24">
              <CardHeader>
                <Badge variant="cultural" className="w-fit">
                  Culture & Heritage
                </Badge>
                <CardTitle className="mt-2 flex items-center gap-2 text-base">
                  <LayoutDashboard className="size-4 text-cultural" />
                  Regional Arts & Traditions
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-secondary-ink">
                  Dedicated heritage guides, folk art calendars, and craft cluster profiles will
                  launch in upcoming phases.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <Badge variant="sunset" className="w-fit">
                  Events (Phase 2+)
                </Badge>
                <CardTitle className="mt-2 flex items-center gap-2 text-base">
                  <Calendar className="size-4 text-sunset" />
                  Karnataka Utsavas & Fairs
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-secondary-ink">
                  Mysuru Dasara, Hampi Utsav, Karaga, and local district festivals will connect
                  through the verified directory.
                </p>
              </CardContent>
            </Card>

            <Card id="trip-planner-preview" className="scroll-mt-24">
              <CardHeader>
                <Badge variant="coastal" className="w-fit">
                  Trip Planner (Phase 4+)
                </Badge>
                <CardTitle className="mt-2 flex items-center gap-2 text-base">
                  <Map className="size-4 text-coastal" />
                  Smart Itinerary Builder
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-secondary-ink">
                  AI-assisted route planning across Karnataka districts is reserved for Phase 4
                  after core listings and bookings.
                </p>
              </CardContent>
            </Card>
          </div>
        </Container>
      </section>
    </div>
  );
}
