import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, MapPin } from "lucide-react";

import { Container } from "@/components/common/Container";
import { SectionHeading } from "@/components/common/SectionHeading";
import { CategoryIllustration } from "@/components/public/CategoryIllustration";
import { HomeHeroSection } from "@/components/public/HomeHeroSection";
import { KarnatakaDistrictsPartnerMap } from "@/components/public/KarnatakaDistrictsPartnerMap";
import { ListYourBusinessSection } from "@/components/public/ListYourBusinessSection";
import {
  PublicDestinationCard,
  PublicServiceCard,
} from "@/components/public/TourismCards";
import { env } from "@/config/env";
import { BRANDING } from "@/constants/branding";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import { optimizeCloudinaryUrl } from "@/lib/cloudinary-url";
import { getPublicDistricts, getPublicHome, getPublicServices } from "@/services/public.service";
import type { PublicCategoryItem, PublicDestinationSummary } from "@/types/public";

export const metadata: Metadata = {
  title: `${BRANDING.name} — Discover Karnataka`,
  description:
    "Explore Karnataka destinations, verified local stays, guides, culture, food, crafts, and adventure experiences across Karnataka.",
  alternates: {
    canonical: "/",
  },
};

export const revalidate = 600;

const CATEGORY_SHORT_LABELS: Record<string, string> = {
  accommodation: "Stays",
  "tourist-guides": "Guides",
  "cultural-activities": "Culture",
  "local-food": "Food",
  "adventure-tourism": "Adventure",
  transportation: "Transport",
  handicrafts: "Crafts",
  "rural-tourism": "Rural",
};

function findDestination(
  destinations: PublicDestinationSummary[],
  matchers: readonly string[]
): PublicDestinationSummary | undefined {
  return destinations.find((d) => {
    const hay = `${d.slug} ${d.name} ${d.district_slug ?? ""} ${d.district_name ?? ""}`.toLowerCase();
    return matchers.some((m) => hay.includes(m));
  });
}

async function HomeDiscoverySections() {
  const [homeData, featuredServicesData, districtsData] = await Promise.all([
    getPublicHome(),
    getPublicServices({ page: 1, page_size: 6 }),
    getPublicDistricts({ page: 1, page_size: 35, sort: "alpha_asc" }),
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
  const districts = districtsData?.items ?? [];

  const coorgMatch = findDestination(featuredDestinations, ["kodagu", "coorg"]);
  const mysuruMatch = findDestination(featuredDestinations, ["mysuru", "mysore"]);

  const spotlightCards = [
    {
      title: "Coorg",
      href: coorgMatch ? `/destinations/${coorgMatch.slug}` : "/districts/kodagu",
      imageUrl:
        optimizeCloudinaryUrl(
          coorgMatch?.primary_image_url ?? BRANDING.publicImages.heroWesternGhats,
          960
        ) ?? BRANDING.publicImages.heroWesternGhats,
      alt: coorgMatch?.primary_image_alt ?? "Misty green coffee hills of Coorg (Kodagu), Karnataka",
    },
    {
      title: "Mysuru",
      href: mysuruMatch ? `/destinations/${mysuruMatch.slug}` : "/districts/mysuru",
      imageUrl:
        optimizeCloudinaryUrl(
          mysuruMatch?.primary_image_url ?? BRANDING.publicImages.mysuruPalace,
          960
        ) ?? BRANDING.publicImages.mysuruPalace,
      alt: mysuruMatch?.primary_image_alt ?? "Illuminated Mysuru Palace heritage architecture, Karnataka",
    },
  ] as const;

  const bannerSrc =
    optimizeCloudinaryUrl(BRANDING.publicImages.hampiChariot, 1600) ??
    BRANDING.publicImages.hampiChariot;

  return (
    <div className="space-y-8 sm:space-y-12">
      {/* 1. Eight Service Categories (4x2 Mobile, 8x1 Single Row Desktop up to 1440px) */}
      <section aria-label="Tourism Categories" className="pt-5 sm:pt-7">
        <Container size="wide">
          <div className="grid grid-cols-4 gap-x-2.5 gap-y-4 lg:grid-cols-8 lg:gap-4">
            {categories.slice(0, 8).map((cat) => {
              const shortLabel = CATEGORY_SHORT_LABELS[cat.slug] ?? cat.name;
              return (
                <Link
                  key={cat.slug}
                  href={`/categories/${cat.slug}`}
                  className="group flex flex-col items-center rounded-2xl px-1 py-1.5 text-center transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E5B37]"
                >
                  <div className="flex size-16 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:scale-105 sm:size-[74px]">
                    <CategoryIllustration slug={cat.slug} className="size-14 sm:size-16" />
                  </div>
                  <span className="mt-1.5 text-xs font-semibold tracking-tight text-[#172B24] group-hover:text-[#0E5B37] sm:text-[13px]">
                    {shortLabel}
                  </span>
                </Link>
              );
            })}
          </div>
        </Container>
      </section>

      {/* 2. Discover Karnataka Banner featuring Hampi */}
      <section aria-label="Discover Karnataka">
        <Container size="wide">
          <Link
            href="/explore"
            className="group relative block h-[196px] w-full overflow-hidden rounded-2xl bg-[#1F2F28] shadow-[0_6px_20px_rgba(23,43,36,0.08)] sm:h-[300px] lg:h-[360px]"
          >
            <Image
              src={bannerSrc}
              alt="Hampi Stone Chariot UNESCO heritage site in Karnataka"
              fill
              priority
              sizes="(max-width: 768px) 100vw, 1440px"
              className="object-cover object-center transition-transform duration-500 group-hover:scale-[1.02]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/30 to-transparent"
            />
            <div className="relative z-10 flex h-full flex-col justify-end p-5 sm:justify-center sm:p-10 lg:p-14">
              <div className="max-w-md">
                <h1 className="font-brand-serif text-[30px] leading-[1.08] font-bold tracking-tight text-white sm:text-[48px] lg:text-[56px]">
                  Discover
                  <br />
                  Karnataka
                </h1>
                <svg
                  viewBox="0 0 180 12"
                  fill="none"
                  aria-hidden="true"
                  className="mt-1.5 h-2.5 w-32 sm:w-48"
                >
                  <path
                    d="M3 4C48 11 118 9 176 3"
                    stroke="#F2B418"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            </div>
          </Link>
        </Container>
      </section>

      {/* 3. Coorg and Mysuru Destination Cards Side-by-Side */}
      <section aria-label="Featured Karnataka Destinations">
        <Container size="wide">
          <div className="grid grid-cols-2 gap-3 sm:gap-5">
            {spotlightCards.map((card) => (
              <Link
                key={card.title}
                href={card.href}
                className="group relative block aspect-[4/3] overflow-hidden rounded-2xl bg-[#1F2F28] shadow-[0_6px_18px_rgba(23,43,36,0.08)] sm:aspect-[16/9]"
              >
                <Image
                  src={card.imageUrl}
                  alt={card.alt}
                  fill
                  sizes="(max-width: 768px) 50vw, 700px"
                  className="object-cover object-center transition-transform duration-500 group-hover:scale-[1.04]"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent"
                />
                <span className="font-brand-serif relative z-10 flex h-full items-end p-3.5 text-xl font-bold tracking-tight text-white sm:p-6 sm:text-[30px]">
                  {card.title}
                </span>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      {/* 4. Popular Destinations Across Karnataka (Hidden if no DB records) */}
      {featuredDestinations.length > 0 && (
        <section aria-labelledby="home-destinations-heading">
          <Container size="wide" className="space-y-4 sm:space-y-6">
            <div className="flex items-end justify-between gap-3">
              <SectionHeading
                eyebrow="Destinations"
                title="Popular Destinations Across Karnataka"
                description="Heritage monuments, misty Western Ghats hills, and coastal escapes."
              />
              <Link
                href="/destinations"
                className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#0E5B37] hover:underline sm:text-sm"
              >
                View All
                <ArrowRight className="size-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {featuredDestinations.slice(0, 6).map((dest) => (
                <PublicDestinationCard key={dest.id} destination={dest} />
              ))}
            </div>
          </Container>
        </section>
      )}

      {/* 5. Featured Local Experiences (Hidden if no DB records) */}
      {featuredServices.length > 0 && (
        <section
          aria-labelledby="home-services-heading"
          className="border-y border-[#E7E2D8] bg-white/75 py-8 sm:py-12"
        >
          <Container size="wide" className="space-y-4 sm:space-y-6">
            <div className="flex items-end justify-between gap-3">
              <SectionHeading
                eyebrow="Experiences"
                title="Featured Local Experiences"
                description="Verified stays, local guides, regional cuisine, crafts, and tours across Karnataka."
              />
              <Link
                href="/search?entity_type=service"
                className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#0E5B37] hover:underline sm:text-sm"
              >
                Browse All
                <ArrowRight className="size-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {featuredServices.map((svc) => (
                <PublicServiceCard key={svc.id} service={svc} />
              ))}
            </div>
          </Container>
        </section>
      )}

      {/* 6. Local Partners — Interactive 31-District Karnataka Map */}
      <KarnatakaDistrictsPartnerMap
        districts={districts}
        featuredBusinesses={featuredBusinesses}
      />

      {/* 7. Explore Karnataka by District (Hidden if no DB records) */}
      {districts.length > 0 && (
        <section aria-labelledby="home-districts-heading">
          <Container size="wide" className="space-y-4 sm:space-y-6">
            <div className="flex items-end justify-between gap-3">
              <SectionHeading
                eyebrow="31 Districts"
                title="Explore Karnataka by District"
                description="Browse regional culture, landscapes, and local hosts district by district."
              />
              <Link
                href="/districts"
                className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#0E5B37] hover:underline sm:text-sm"
              >
                All Districts
                <ArrowRight className="size-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(districts.filter((d) => d.is_featured).length > 0
                ? districts.filter((d) => d.is_featured)
                : districts
              )
                .slice(0, 8)
                .map((dist) => (
                <Link
                  key={dist.id}
                  href={`/districts/${dist.slug}`}
                  className="group flex items-center justify-between gap-2 rounded-2xl border border-[#E7E2D8] bg-white p-3.5 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0E5B37]/40 hover:shadow-md"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF5F1] text-[#0E5B37]">
                      <MapPin className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#172B24] group-hover:text-[#0E5B37]">
                        {dist.name}
                      </p>
                      <p className="truncate text-[11px] text-[#5F6F66]">{dist.region}</p>
                    </div>
                  </div>
                  <ArrowRight className="hidden size-4 shrink-0 text-[#8C968F] group-hover:text-[#0E5B37] sm:block" />
                </Link>
              ))}
            </div>
          </Container>
        </section>
      )}

      {/* 8. List Your Business Section */}
      <ListYourBusinessSection />
    </div>
  );
}

function HomeSectionsSkeleton() {
  return (
    <Container size="wide" className="space-y-6 pt-6 pb-10">
      <div className="grid grid-cols-4 gap-3 lg:grid-cols-8">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div key={idx} className="h-20 animate-pulse rounded-2xl bg-[#EFEAE0]" />
        ))}
      </div>
      <div className="h-[220px] animate-pulse rounded-2xl bg-[#EFEAE0] sm:h-[340px]" />
      <div className="grid grid-cols-2 gap-4">
        <div className="aspect-[4/3] animate-pulse rounded-2xl bg-[#EFEAE0] sm:aspect-[16/9]" />
        <div className="aspect-[4/3] animate-pulse rounded-2xl bg-[#EFEAE0] sm:aspect-[16/9]" />
      </div>
    </Container>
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
    <div className="min-h-full bg-[#FAF7F0]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Search Bar */}
      <HomeHeroSection />

      {/* Categories, Banner, Coorg & Mysuru, Popular Destinations, Experiences, Businesses, Districts & Business CTA */}
      <Suspense fallback={<HomeSectionsSkeleton />}>
        <HomeDiscoverySections />
      </Suspense>
    </div>
  );
}
