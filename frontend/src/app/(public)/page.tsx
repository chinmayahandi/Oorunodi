import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Compass, Landmark, MapPin, Trees } from "lucide-react";

import { Container } from "@/components/common/Container";
import { EmptyState } from "@/components/common/EmptyState";
import { CardGridSkeleton } from "@/components/common/LoadingScreen";
import { SectionHeading } from "@/components/common/SectionHeading";
import { HomeHeroSection } from "@/components/public/HomeHeroSection";
import {
  PublicBusinessCard,
  PublicCategoryCard,
  PublicDestinationCard,
  PublicServiceCard,
} from "@/components/public/TourismCards";
import { Button } from "@/components/ui/button";
import { env } from "@/config/env";
import { BRANDING } from "@/constants/branding";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import { getPublicDistricts, getPublicHome, getPublicServices } from "@/services/public.service";
import type { PublicCategoryItem } from "@/types/public";

export const metadata: Metadata = {
  title: `${BRANDING.name} — Discover Karnataka, Experience Local`,
  description:
    "Explore Karnataka districts, popular tourist destinations, eight local tourism experiences, and verified local businesses across Karnataka.",
  alternates: {
    canonical: "/",
  },
};

export const revalidate = 600;

async function HeroWithDistricts() {
  const allDistrictsPage = await getPublicDistricts({ page: 1, page_size: 35, sort: "alpha_asc" });
  return <HomeHeroSection districts={allDistrictsPage?.items ?? []} />;
}

async function HomeDiscoverySections() {
  const [homeData, featuredServicesData] = await Promise.all([
    getPublicHome(),
    getPublicServices({ page: 1, page_size: 6 }),
  ]);

  const categories: PublicCategoryItem[] =
    homeData?.categories && homeData.categories.length > 0
      ? homeData.categories
      : SERVICE_CATEGORIES.map((c, idx) => ({
          id: c.id,
          slug: c.slug,
          name: c.name,
          name_kn: c.nameKn,
          description: c.description,
          icon_name: c.iconName,
          display_order: idx + 1,
          published_service_count: 0,
        }));

  const featuredDestinations = homeData?.featured_destinations ?? [];
  const featuredServices = featuredServicesData?.items ?? [];
  const featuredBusinesses = homeData?.featured_businesses ?? [];

  const themeGroups = [
    {
      label: "Heritage & Monuments",
      href: "/destinations?tourism_type=heritage",
      icon: Landmark,
    },
    {
      label: "Nature & Western Ghats",
      href: "/destinations?tourism_type=nature",
      icon: Trees,
    },
    {
      label: "Coastal & Rural Trails",
      href: "/destinations?tourism_type=coastal",
      icon: Compass,
    },
    {
      label: "Culture & Festivals",
      href: "/culture",
      icon: MapPin,
    },
  ];

  return (
    <>
      {/* 2. All Eight Tourism Categories (Compact horizontal swipe on mobile, 4-col grid on desktop) */}
      <section aria-labelledby="home-categories-heading">
        <Container className="space-y-4 sm:space-y-6">
          <div className="flex items-end justify-between gap-3">
            <SectionHeading
              eyebrow="Experiences"
              title="Browse by Category"
              description="Verified stays, local guides, cultural arts, food, adventure, transport, crafts, and rural trails."
            />
            <Link
              href="/categories"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#126B45] hover:underline sm:text-sm"
            >
              All 8
              <ArrowRight className="size-3.5" />
            </Link>
          </div>

          <div className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-2 sm:grid sm:grid-cols-2 sm:gap-3 sm:overflow-visible sm:pb-0 lg:grid-cols-4">
            {categories.map((cat) => (
              <div key={cat.slug} className="w-[144px] shrink-0 snap-start sm:w-auto">
                <PublicCategoryCard category={cat} />
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* 3. Popular Karnataka Destinations */}
      <section aria-labelledby="home-destinations-heading">
        <Container className="space-y-4 sm:space-y-6">
          <div className="flex items-end justify-between gap-3">
            <SectionHeading
              eyebrow="Destinations"
              title="Popular Places in Karnataka"
              description="Iconic heritage monuments, misty hill stations, and coastal getaways."
            />
            <div className="flex shrink-0 items-center gap-3">
              <Link
                href="/map"
                className="hidden text-xs font-semibold text-[#64748B] hover:text-[#126B45] sm:inline-block sm:text-sm"
              >
                Map
              </Link>
              <Link
                href="/destinations"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#126B45] hover:underline sm:text-sm"
              >
                View All
                <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </div>

          {featuredDestinations.length > 0 ? (
            <div className="flex snap-x snap-mandatory gap-3.5 overflow-x-auto pb-2 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:pb-0 lg:grid-cols-3">
              {featuredDestinations.map((dest) => (
                <div key={dest.id} className="w-[272px] shrink-0 snap-start sm:w-auto">
                  <PublicDestinationCard destination={dest} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="Destinations are currently unavailable"
              description="Browse Karnataka districts while destination listings load."
            />
          )}
        </Container>
      </section>

      {/* 4. Eligible Published Services (Instant Booking Ready) */}
      <section
        aria-labelledby="home-services-heading"
        className="border-y border-[#E2E8F0] bg-white py-8 sm:py-12"
      >
        <Container className="space-y-4 sm:space-y-6">
          <div className="flex items-end justify-between gap-3">
            <SectionHeading
              eyebrow="Instant Booking"
              title="Verified Experiences & Stays"
              description="Real INR pricing and live availability from administrator-verified local partners."
            />
            <Link
              href="/search?entity_type=service"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#126B45] hover:underline sm:text-sm"
            >
              Browse All
              <ArrowRight className="size-3.5" />
            </Link>
          </div>

          {featuredServices.length > 0 ? (
            <div className="flex snap-x snap-mandatory gap-3.5 overflow-x-auto pb-2 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:pb-0 lg:grid-cols-3">
              {featuredServices.map((svc) => (
                <div key={svc.id} className="w-[280px] shrink-0 snap-start sm:w-auto">
                  <PublicServiceCard service={svc} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No published services available yet"
              description="Verified local services appear here once partners publish listings."
            />
          )}

          {/* Compact Regional Themes Strip */}
          <div className="grid grid-cols-2 gap-2.5 pt-2 lg:grid-cols-4">
            {themeGroups.map((group) => {
              const Icon = group.icon;
              return (
                <Link
                  key={group.label}
                  href={group.href}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAF9] px-3 py-2.5 transition-colors hover:border-[#126B45]/40 hover:bg-[#126B45]/5"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#126B45]/10 text-[#126B45]">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <span className="truncate text-xs font-semibold text-[#172B24] sm:text-sm">
                      {group.label}
                    </span>
                  </span>
                  <ArrowRight className="hidden size-3.5 shrink-0 text-[#64748B] sm:block" />
                </Link>
              );
            })}
          </div>
        </Container>
      </section>

      {/* 5. Verified Local Businesses */}
      <section aria-labelledby="home-businesses-heading">
        <Container className="space-y-4 sm:space-y-6">
          <div className="flex items-end justify-between gap-3">
            <SectionHeading
              eyebrow="Local Partners"
              title="Verified Local Businesses"
              description="Administrator-approved hospitality, guide, food, and heritage businesses."
            />
            <Link
              href="/businesses"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#126B45] hover:underline sm:text-sm"
            >
              Directory
              <ArrowRight className="size-3.5" />
            </Link>
          </div>

          {featuredBusinesses.length > 0 ? (
            <div className="flex snap-x snap-mandatory gap-3.5 overflow-x-auto pb-2 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:pb-0 lg:grid-cols-3">
              {featuredBusinesses.map((biz) => (
                <div key={biz.id} className="w-[272px] shrink-0 snap-start sm:w-auto">
                  <PublicBusinessCard business={biz} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No verified businesses published yet"
              description="Administrator-approved local tourism businesses appear here."
              action={
                <Button variant="primary" size="sm" asChild>
                  <Link href="/register/business">Register Business</Link>
                </Button>
              }
            />
          )}
        </Container>
      </section>
    </>
  );
}

export default function HomePage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: BRANDING.name,
    url: env.appUrl,
    potentialAction: {
      "@type": "SearchAction",
      target: `${env.appUrl}/search?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };

  return (
    <div className="space-y-8 pb-12 sm:space-y-12 sm:pb-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* 1. Hero + Search */}
      <Suspense fallback={<HomeHeroSection districts={[]} />}>
        <HeroWithDistricts />
      </Suspense>

      {/* 2–5. Categories, Destinations, Services, Verified Businesses */}
      <Suspense
        fallback={
          <Container className="space-y-6">
            <CardGridSkeleton count={6} />
          </Container>
        }
      >
        <HomeDiscoverySections />
      </Suspense>

      {/* 6. Compact Business Partner Strip */}
      <section aria-labelledby="home-business-cta">
        <Container>
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#126B45]/20 bg-[#064E3B] p-5 text-white sm:flex-row sm:items-center sm:gap-6 sm:p-7">
            <div className="max-w-2xl space-y-1.5">
              <span className="inline-block text-[11px] font-semibold tracking-wider text-[#F5B700] uppercase">
                Partner with OoruNodi
              </span>
              <h2 id="home-business-cta" className="text-lg font-bold sm:text-2xl">
                List your local Karnataka tourism business
              </h2>
              <p className="hidden text-sm leading-relaxed text-white/85 sm:block">
                Register homestays, tourist guides, cultural performances, local cuisine, or rural
                experiences for verified discovery.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button variant="gold" size="sm" asChild>
                <Link href="/register/business">
                  <BadgeCheck className="size-4" />
                  Register Business
                </Link>
              </Button>
              <Button variant="secondary" size="sm" asChild>
                <Link href="/login?portal=business">Business Portal</Link>
              </Button>
            </div>
          </div>
        </Container>
      </section>
    </div>
  );
}
