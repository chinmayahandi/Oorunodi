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
  title: `${BRANDING.name} (${BRANDING.kannadaName}) — Discover the Real Karnataka`,
  description:
    "Explore Karnataka districts, heritage destinations like Mysuru, Hampi, and Kodagu, eight tourism service categories, verified local businesses, culture, and festivals.",
  alternates: {
    canonical: "/",
  },
};

export const dynamic = "force-dynamic";

const WHY_CHOOSE_ITEMS = [
  {
    icon: MapPin,
    title: "Discover Local Destinations",
    description:
      "Verified geographical hierarchy connecting Karnataka districts, taluks, villages, and heritage landmarks.",
  },
  {
    icon: Store,
    title: "Support Local Entrepreneurs",
    description:
      "Empower homestay hosts, regional guides, folk artists, and artisans across rural and urban Karnataka.",
  },
  {
    icon: Landmark,
    title: "Explore Karnataka's Culture",
    description:
      "Celebrate regional traditions from Mysuru Dasara and Yakshagana to Channapatna lacquerware and local cuisine.",
  },
  {
    icon: ShieldCheck,
    title: "Find Verified Tourism Businesses",
    description:
      "Only businesses approved through OoruNodi verification and active publication checks appear publicly.",
  },
  {
    icon: Compass,
    title: "Category-Specific Details",
    description:
      "Structured tourism taxonomy spanning stays, guides, culture, food, adventure, transport, crafts, and rural stays.",
  },
  {
    icon: Users,
    title: "Prepared for Future Bookings",
    description:
      "Clear Phase 3 discovery experience engineered cleanly ahead of Phase 7 online booking and payment workflows.",
  },
] as const;

export default async function HomePage() {
  const [homeData, allDistrictsPage] = await Promise.all([
    getPublicHome(),
    getPublicDistricts({ page: 1, page_size: 35, sort: "alpha_asc" }),
  ]);

  const categories: PublicCategoryItem[] =
    homeData?.categories && homeData.categories.length > 0
      ? homeData.categories
      : SERVICE_CATEGORIES.map((c, idx) => ({
          id: c.id,
          slug: c.slug,
          name: c.name,
          nameKn: undefined,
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
  const allDistricts = allDistrictsPage?.items ?? featuredDistricts;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: BRANDING.name,
    alternateName: BRANDING.kannadaName,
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

      {/* Section 1: Hero */}
      <HomeHeroSection districts={allDistricts} />

      {/* Section 2: Explore by Service Category */}
      <section aria-labelledby="home-categories-heading">
        <Container className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Eight Tourism Pillars"
              title="Explore by Service Category"
              titleKn="ಸೇವಾ ವಿಭಾಗದ ಮೂಲಕ ಕರ್ನಾಟಕವನ್ನು ಅನ್ವೇಷಿಸಿ"
              description="Browse Karnataka's eight approved local tourism service categories with real published service counts."
            />
            <Button variant="secondary" size="sm" asChild>
              <Link href="/categories">
                All 8 Categories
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

      {/* Section 3: Explore Karnataka by District */}
      <section aria-labelledby="home-districts-heading">
        <Container className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Pilot & State Districts"
              title="Explore Karnataka by District"
              titleKn="ಜಿಲ್ಲೆಗಳ ಮೂಲಕ ಕರ್ನಾಟಕವನ್ನು ಅನ್ವೇಷಿಸಿ"
              description="Starting with Mysuru, Vijayanagara (home to Hampi), and Kodagu, alongside all 31 districts of Karnataka."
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
              title="District directory awaiting Phase 3 database seed"
              description="Apply supabase/migrations/202612110010 and supabase/seed_phase3_karnataka.sql to display live Karnataka districts from Supabase."
            />
          )}
        </Container>
      </section>

      {/* Section 4: Popular Tourist Destinations */}
      <section aria-labelledby="home-destinations-heading">
        <Container className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Verified Highlights"
              title="Popular Tourist Destinations"
              titleKn="ಜನಪ್ರಿಯ ಪ್ರವಾಸಿ ತಾಣಗಳು"
              description="Curated pilot destinations across Mysuru, Hampi (Vijayanagara), and Kodagu with verified geographic coordinates."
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
              title="No published destinations available yet"
              description="Published destinations appear here automatically once seeded or published in Supabase."
            />
          )}
        </Container>
      </section>

      {/* Section 5: Culture & Heritage */}
      <section aria-labelledby="home-culture-heading" className="border-y border-border/70 bg-white/70 py-14">
        <Container className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Living Traditions"
              title="Culture, Heritage & Regional Cuisine"
              titleKn="ಕರ್ನಾಟಕದ ಸಂಸ್ಕೃತಿ, ಪರಂಪರೆ ಮತ್ತು ಕಲೆ"
              description="From Mysuru Dasara, Yakshagana, Dollu Kunitha, and Kambala to Hampi stone heritage, Channapatna toys, silk weaving, and regional cuisine."
            />
            <Button variant="secondary" size="sm" asChild>
              <Link href="/culture">
                Explore All Culture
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
              title="Cultural showcase awaiting database seed"
              description="Verified Karnataka cultural records appear here once Phase 3 seed data is applied."
            />
          )}
        </Container>
      </section>

      {/* Section 6: Featured Local Businesses */}
      <section aria-labelledby="home-businesses-heading">
        <Container className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Verified Partners"
              title="Featured Local Businesses"
              titleKn="ಪರಿಶೀಲಿಸಿದ ಸ್ಥಳೀಯ ಪ್ರವಾಸಿ ಉದ್ಯಮಗಳು"
              description="Only businesses with approved verification and active publication status are listed publicly."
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
              description="OoruNodi displays only approved and published local tourism businesses. Full business onboarding and verification launch in Phase 4—entrepreneurs can create an account today."
              actionLabel="Register Your Business"
              onAction={undefined}
            />
          )}
        </Container>
      </section>

      {/* Section 7: Festivals & Events */}
      <section aria-labelledby="home-events-heading">
        <Container className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Festivals & Utsavas"
              title="Festivals and Cultural Events"
              titleKn="ಕರ್ನಾಟಕದ ಉತ್ಸವಗಳು ಮತ್ತು ಸಾಂಸ್ಕೃತಿಕ ಕಾರ್ಯಕ್ರಮಗಳು"
              description="Verified cultural events across Karnataka districts. Unconfirmed upcoming annual dates are transparently marked as Dates TBA."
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
              title="No published events currently listed"
              description="Published Karnataka cultural events will appear here."
            />
          )}
        </Container>
      </section>

      {/* Section 8: Why Choose OoruNodi */}
      <section aria-labelledby="home-why-heading">
        <Container className="space-y-8">
          <SectionHeading
            eyebrow="Why Choose OoruNodi"
            title="Built for Authentic Local Discovery"
            titleKn="ಊರು ನೋಡಿ ಪೋರ್ಟಲ್‌ನ ಪ್ರಮುಖ ಉದ್ದೇಶಗಳು"
            description="Designed to elevate local Karnataka tourism enterprises while giving travelers accurate, culturally grounded information."
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {WHY_CHOOSE_ITEMS.map((item) => {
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

      {/* Section 9: Business Registration CTA */}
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
                  Partner with OoruNodi Across Karnataka
                </h2>
                <p className="max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
                  Whether you run a homestay, guide heritage walks, stage cultural performances,
                  host regional meals, lead treks, provide tour vehicles, craft handicrafts, or
                  welcome guests to your farm—create your Business Owner account today.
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
                    Register Your Business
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
