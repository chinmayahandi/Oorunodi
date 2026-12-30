import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Compass, Map } from "lucide-react";

import { Container } from "@/components/common/Container";
import { SectionHeading } from "@/components/common/SectionHeading";
import { GlobalSearchInput } from "@/components/public/GlobalSearchInput";
import {
  PublicCategoryCard,
  PublicDestinationCard,
  PublicDistrictCard,
  PublicServiceCard,
} from "@/components/public/TourismCards";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { fetchSmartRecommendations } from "@/services/phase8.service";
import { getPublicHome, getPublicServices } from "@/services/public.service";

export const metadata: Metadata = {
  title: "Explore Karnataka",
  description:
    "Explore Karnataka's districts, popular tourist destinations, eight tourism categories, verified services, and interactive map.",
  alternates: { canonical: "/explore" },
};

export const revalidate = 600;

const TOURISM_THEMES = [
  { slug: "heritage", label: "Heritage" },
  { slug: "nature", label: "Nature" },
  { slug: "coastal", label: "Coastal" },
  { slug: "rural", label: "Rural" },
  { slug: "religious", label: "Religious" },
  { slug: "adventure", label: "Adventure" },
  { slug: "cultural", label: "Cultural" },
] as const;

export default async function ExploreKarnatakaPage() {
  const [home, servicesData, recResponse] = await Promise.all([
    getPublicHome(),
    getPublicServices({ page: 1, page_size: 6 }),
    fetchSmartRecommendations().catch(() => null),
  ]);

  const services = servicesData?.items ?? [];
  const recommended = recResponse?.data.recommended_for_you ?? [];

  return (
    <div className="py-5 sm:py-12">
      <Container className="space-y-8 sm:space-y-12">
        <div className="space-y-3 sm:space-y-4">
          <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Explore Karnataka" }]} />
          <div className="flex flex-wrap items-end justify-between gap-3">
            <SectionHeading
              eyebrow="Karnataka Discovery"
              title="Explore Karnataka"
              description="Discover districts, verified tourist destinations, bookable local experiences, and regional themes."
            />
            <div className="flex shrink-0 gap-2">
              <Button variant="primary" size="sm" asChild>
                <Link href="/trip-planner">
                  Trip Planner
                </Link>
              </Button>
              <Button variant="secondary" size="sm" asChild>
                <Link href="/map">
                  <Map className="size-3.5" />
                  Map
                </Link>
              </Button>
              <Button variant="secondary" size="sm" asChild>
                <Link href="/districts">Districts</Link>
              </Button>
            </div>
          </div>

          <GlobalSearchInput placeholder="Search destinations, stays, guides, food..." />

          {/* Tourism Themes Horizontal Strip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap">
            {TOURISM_THEMES.map((theme) => (
              <Link
                key={theme.slug}
                href={`/destinations?tourism_type=${theme.slug}`}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-[#172B24] transition-colors hover:border-[#126B45]/40 hover:bg-[#126B45]/5 hover:text-[#126B45]"
              >
                <Compass className="size-3.5 text-[#126B45]" />
                {theme.label}
              </Link>
            ))}
          </div>
        </div>

        {/* Service Categories */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-[#172B24] sm:text-xl">Categories</h2>
            <Link
              href="/categories"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#126B45] hover:underline sm:text-sm"
            >
              All 8 <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-2 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:pb-0 lg:grid-cols-4">
            {(home?.categories ?? []).map((cat) => (
              <div key={cat.slug} className="w-[144px] shrink-0 snap-start sm:w-auto">
                <PublicCategoryCard category={cat} />
              </div>
            ))}
          </div>
        </section>

        {/* Bookable Services */}
        {services.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#172B24] sm:text-xl">
                Bookable Experiences
              </h2>
              <Link
                href="/search?entity_type=service"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#126B45] hover:underline sm:text-sm"
              >
                View all <ArrowRight className="size-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((service) => (
                <PublicServiceCard key={service.id} service={service} />
              ))}
            </div>
          </section>
        )}

        {/* Recommended for Travelers */}
        {recommended.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#172B24] sm:text-xl">
                Recommended Experiences
              </h2>
              <Link
                href="/trip-planner"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#126B45] hover:underline sm:text-sm"
              >
                Plan Your Trip <ArrowRight className="size-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {recommended.slice(0, 3).map((service) => (
                <PublicServiceCard key={`rec-${service.id}`} service={service} />
              ))}
            </div>
          </section>
        )}

        {/* Featured Destinations */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-[#172B24] sm:text-xl">Popular Destinations</h2>
            <Link
              href="/destinations"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#126B45] hover:underline sm:text-sm"
            >
              Browse all <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(home?.featured_destinations ?? []).map((dest) => (
              <PublicDestinationCard key={dest.id} destination={dest} />
            ))}
          </div>
        </section>

        {/* Featured Districts */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-[#172B24] sm:text-xl">Featured Districts</h2>
            <Link
              href="/districts"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#126B45] hover:underline sm:text-sm"
            >
              All districts <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(home?.featured_districts ?? []).map((district) => (
              <PublicDistrictCard key={district.id} district={district} />
            ))}
          </div>
        </section>
      </Container>
    </div>
  );
}
