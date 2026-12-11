import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Compass,
  Landmark,
  MapPin,
  ShieldCheck,
  Sparkles,
  Store,
  Users,
} from "lucide-react";

import { Container } from "@/components/common/Container";
import { EmptyState } from "@/components/common/EmptyState";
import { CardGridSkeleton } from "@/components/common/LoadingScreen";
import { SectionHeading } from "@/components/common/SectionHeading";
import { HomeHeroSection } from "@/components/public/HomeHeroSection";
import {
  PublicBusinessCard,
  PublicCategoryCard,
  PublicCultureCard,
  PublicDestinationCard,
  PublicDistrictCard,
  PublicEventCard,
} from "@/components/public/TourismCards";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { env } from "@/config/env";
import { BRANDING } from "@/constants/branding";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import { getPublicDistricts, getPublicHome } from "@/services/public.service";
import type { PublicCategoryItem } from "@/types/public";

export const metadata: Metadata = {
  title: `${BRANDING.name} — Discover Authentic Local Karnataka`,
  description:
    "Explore Karnataka districts, heritage destinations including Mysuru, Hampi, and Kodagu, eight local tourism experiences, verified businesses, culture, and festivals.",
  alternates: {
    canonical: "/",
  },
};

export const revalidate = 600;

const BENEFITS_OF_OORUNODI = [
  {
    icon: MapPin,
    title: "Curated District & Destination Guides",
    description:
      "Navigate Karnataka accurately by official districts, taluks, and verified regional landmarks.",
  },
  {
    icon: Store,
    title: "Support Local Tourism Hosts",
    description:
      "Connect directly with homestay owners, local storytellers, folk artists, and village artisans.",
  },
  {
    icon: Landmark,
    title: "Celebrate Living Culture",
    description:
      "Discover Mysuru Dasara, Yakshagana, Dollu Kunitha, Hampi monuments, Channapatna crafts, and regional food.",
  },
  {
    icon: ShieldCheck,
    title: "Verified Partners Only",
    description:
      "Every listed business completes verification checks before appearing in public search or directories.",
  },
  {
    icon: Compass,
    title: "Tailored Experience Filters",
    description:
      "Compare stays, guided walks, food experiences, treks, transport, handicrafts, and rural visits effortlessly.",
  },
  {
    icon: Users,
    title: "Built for Authentic Travel",
    description:
      "Transparent seasonal timings, honest event calendars, and direct local discovery across Karnataka.",
  },
] as const;

async function HeroWithDistricts() {
  const allDistrictsPage = await getPublicDistricts({ page: 1, page_size: 35, sort: "alpha_asc" });
  return <HomeHeroSection districts={allDistrictsPage?.items ?? []} />;
}

async function HomeSecondarySections() {
  const homeData = await getPublicHome();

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

  const featuredDistricts = homeData?.featured_districts ?? [];
  const featuredDestinations = homeData?.featured_destinations ?? [];
  const featuredBusinesses = homeData?.featured_businesses ?? [];
  const featuredCulture = homeData?.featured_culture ?? [];
  const featuredEvents = homeData?.featured_events ?? [];

  return (
    <>
      {/* Section 3: Explore Local Experiences */}
      <section aria-labelledby="home-categories-heading">
        <Container className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Local Experiences"
              title="Explore Local Experiences"
              description="Browse eight local tourism categories across Karnataka, from homestays and heritage guides to traditional cuisine and crafts."
            />
            <Button variant="secondary" size="sm" asChild>
              <Link href="/categories">
                All Experiences
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {categories.map((cat) => (
              <PublicCategoryCard key={cat.slug} category={cat} />
            ))}
          </div>
        </Container>
      </section>

      {/* Section 4: Popular Destinations */}
      <section aria-labelledby="home-destinations-heading">
        <Container className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Top Highlights"
              title="Popular Destinations"
              description="Discover Mysuru, Hampi (Vijayanagara), Kodagu, and iconic heritage and nature sites across Karnataka."
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link href="/map">Interactive Map</Link>
              </Button>
              <Button variant="secondary" size="sm" asChild>
                <Link href="/destinations">
                  All Destinations
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            </div>
          </div>

          {featuredDestinations.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {featuredDestinations.map((dest) => (
                <PublicDestinationCard key={dest.id} destination={dest} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="Destinations are currently unavailable"
              description="Check back shortly or browse our Karnataka districts directory."
            />
          )}
        </Container>
      </section>

      {/* Section 5: Explore Karnataka by District */}
      <section aria-labelledby="home-districts-heading">
        <Container className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="31 Karnataka Districts"
              title="Explore Karnataka by District"
              description="Browse featured regions including Mysuru, Vijayanagara (home to Hampi), and Kodagu alongside every district across Karnataka."
            />
            <Button variant="secondary" size="sm" asChild>
              <Link href="/districts">
                View All 31 Districts
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>

          {featuredDistricts.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {featuredDistricts.map((district) => (
                <PublicDistrictCard key={district.id} district={district} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="District directory is temporarily unavailable"
              description="Browse destinations or search directly while district listings refresh."
            />
          )}
        </Container>
      </section>

      {/* Section 6: Culture & Heritage */}
      <section aria-labelledby="home-culture-heading" className="border-y border-border/70 bg-white/70 py-14">
        <Container className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Living Traditions"
              title="Culture and Heritage"
              description="From Mysuru Dasara, Yakshagana, Dollu Kunitha, and Kambala to Hampi monuments, Channapatna toys, silk weaving, and regional cuisine."
            />
            <Button variant="secondary" size="sm" asChild>
              <Link href="/culture">
                Explore Culture &amp; Heritage
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>

          {featuredCulture.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {featuredCulture.map((item) => (
                <PublicCultureCard key={item.id} item={item} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No cultural highlights available right now"
              description="Visit the Culture & Heritage directory to explore regional traditions."
            />
          )}
        </Container>
      </section>

      {/* Section 7: Verified Local Businesses */}
      <section aria-labelledby="home-businesses-heading">
        <Container className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Trusted Local Partners"
              title="Verified Local Businesses"
              description="Only verified and approved local tourism businesses appear on OoruNodi."
            />
            <Button variant="secondary" size="sm" asChild>
              <Link href="/businesses">
                Business Directory
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>

          {featuredBusinesses.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {featuredBusinesses.map((biz) => (
                <PublicBusinessCard key={biz.id} business={biz} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No verified businesses published yet"
              description="OoruNodi only lists verified local tourism partners. Own a stay, guide service, restaurant, or craft workshop in Karnataka?"
              action={
                <Button variant="primary" size="sm" asChild>
                  <Link href="/register/business">List Your Business</Link>
                </Button>
              }
            />
          )}
        </Container>
      </section>

      {/* Section 8: Festivals & Events */}
      <section aria-labelledby="home-events-heading">
        <Container className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Festivals & Utsavas"
              title="Festivals and Events"
              description="Seasonal festivals and cultural gatherings across Karnataka. Dates awaiting official confirmation are marked Dates TBA."
            />
            <Button variant="secondary" size="sm" asChild>
              <Link href="/events">
                All Events
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>

          {featuredEvents.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {featuredEvents.map((ev) => (
                <PublicEventCard key={ev.id} event={ev} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No upcoming events currently listed"
              description="Check back soon for Karnataka festival and cultural event updates."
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
    <div className="space-y-16 pb-20 sm:space-y-20">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Sections 1 & 2: Hero + Search stream immediately */}
      <Suspense fallback={<HomeHeroSection districts={[]} />}>
        <HeroWithDistricts />
      </Suspense>

      {/* Secondary Sections stream in parallel without blocking initial hero paint */}
      <Suspense
        fallback={
          <Container className="space-y-6">
            <CardGridSkeleton count={6} />
          </Container>
        }
      >
        <HomeSecondarySections />
      </Suspense>

      {/* Section 9: Benefits of OoruNodi */}
      <section aria-labelledby="home-why-heading">
        <Container className="space-y-8">
          <SectionHeading
            eyebrow="Benefits of OoruNodi"
            title="Built for Authentic Local Discovery"
            description="Connecting curious travelers with verified local hospitality, guides, and regional culture across Karnataka."
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {BENEFITS_OF_OORUNODI.map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.title}>
                  <CardContent className="space-y-2.5 p-5">
                    <div className="flex size-10 items-center justify-center rounded-xl bg-forest/10 text-forest">
                      <Icon className="size-5" aria-hidden="true" />
                    </div>
                    <h3 className="text-base font-bold text-ink">{item.title}</h3>
                    <p className="text-sm leading-relaxed text-secondary-ink">
                      {item.description}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </Container>
      </section>

      {/* Section 10: List Your Business */}
      <section aria-labelledby="home-business-cta">
        <Container>
          <div className="overflow-hidden rounded-3xl border border-forest/20 bg-deep-green p-8 text-white sm:p-10">
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-8">
                <Badge variant="gold">
                  <Sparkles className="size-3" />
                  For Local Tourism Entrepreneurs
                </Badge>
                <h2 id="home-business-cta" className="font-display text-2xl font-bold sm:text-3xl">
                  List Your Business on OoruNodi
                </h2>
                <p className="max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
                  Whether you host a homestay, lead heritage walks, organize cultural performances,
                  serve traditional food, run adventure trips, offer rentals, craft handicrafts, or
                  welcome guests to your farm—join OoruNodi across Karnataka.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SERVICE_CATEGORIES.map((cat) => (
                    <span
                      key={cat.slug}
                      className="rounded-full bg-white/12 px-3 py-1 text-xs font-medium text-white"
                    >
                      {cat.name}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-3 lg:col-span-4 lg:items-end">
                <Button variant="gold" size="lg" asChild className="w-full lg:w-auto">
                  <Link href="/register/business">
                    <BadgeCheck className="size-4" />
                    List Your Business
                  </Link>
                </Button>
                <Button variant="secondary" size="md" asChild className="w-full lg:w-auto">
                  <Link href="/faq">Read Verification FAQ</Link>
                </Button>
              </div>
            </div>
          </div>
        </Container>
      </section>
    </div>
  );
}
