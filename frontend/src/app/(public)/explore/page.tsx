import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Compass, Map } from "lucide-react";

import { Container } from "@/components/common/Container";
import { SectionHeading } from "@/components/common/SectionHeading";
import {
  PublicCategoryCard,
  PublicDestinationCard,
  PublicDistrictCard,
} from "@/components/public/TourismCards";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { getPublicHome } from "@/services/public.service";

export const metadata: Metadata = {
  title: "Explore Karnataka",
  description:
    "Explore Karnataka's districts, pilot tourist destinations (Mysuru, Hampi in Vijayanagara, Kodagu), tourism themes, and interactive map.",
  alternates: { canonical: "/explore" },
};

export const dynamic = "force-dynamic";

const TOURISM_THEMES = [
  { slug: "heritage", label: "Heritage", labelKn: "ಪರಂಪರೆ" },
  { slug: "nature", label: "Nature & Hills", labelKn: "ಪ್ರಕೃತಿ" },
  { slug: "coastal", label: "Coastal", labelKn: "ಕರಾವಳಿ" },
  { slug: "rural", label: "Rural", labelKn: "ಗ್ರಾಮೀಣ" },
  { slug: "religious", label: "Religious", labelKn: "ಧಾರ್ಮಿಕ" },
  { slug: "adventure", label: "Adventure", labelKn: "ಸಾಹಸ" },
  { slug: "cultural", label: "Cultural", labelKn: "ಸಾಂಸ್ಕೃತಿಕ" },
] as const;

export default async function ExploreKarnatakaPage() {
  const home = await getPublicHome();

  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-14">
        <div className="space-y-4">
          <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Explore Karnataka" }]} />
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Karnataka Discovery Hub"
              title="Explore Karnataka"
              titleKn="ಕರ್ನಾಟಕವನ್ನು ಅನ್ವೇಷಿಸಿ"
              description="Navigate districts, taluks, verified tourist destinations, tourism themes, and mapped experiences across Karnataka."
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm" asChild>
                <Link href="/map">
                  <Map className="size-4" />
                  Interactive Map
                </Link>
              </Button>
              <Button variant="secondary" size="sm" asChild>
                <Link href="/districts">All 31 Districts</Link>
              </Button>
            </div>
          </div>

          {/* Tourism Types Quick Filter Strip */}
          <div className="flex flex-wrap gap-2 pt-2">
            {TOURISM_THEMES.map((theme) => (
              <Button key={theme.slug} variant="secondary" size="sm" asChild>
                <Link href={`/destinations?tourism_type=${theme.slug}`}>
                  <Compass className="size-3.5 text-forest" />
                  {theme.label}
                </Link>
              </Button>
            ))}
          </div>
        </div>

        <section className="space-y-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-bold text-ink">Pilot Districts</h2>
            <Link
              href="/districts"
              className="inline-flex items-center gap-1 text-sm font-semibold text-forest hover:underline"
            >
              View all districts <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {(home?.featured_districts ?? []).map((district) => (
              <PublicDistrictCard key={district.id} district={district} />
            ))}
          </div>
        </section>

        <section className="space-y-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-bold text-ink">Featured Destinations</h2>
            <Link
              href="/destinations"
              className="inline-flex items-center gap-1 text-sm font-semibold text-forest hover:underline"
            >
              Browse destinations <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {(home?.featured_destinations ?? []).map((dest) => (
              <PublicDestinationCard key={dest.id} destination={dest} />
            ))}
          </div>
        </section>

        <section className="space-y-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-bold text-ink">Service Categories</h2>
            <Link
              href="/categories"
              className="inline-flex items-center gap-1 text-sm font-semibold text-forest hover:underline"
            >
              All 8 categories <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(home?.categories ?? []).map((cat) => (
              <PublicCategoryCard key={cat.slug} category={cat} />
            ))}
          </div>
        </section>
      </Container>
    </div>
  );
}
