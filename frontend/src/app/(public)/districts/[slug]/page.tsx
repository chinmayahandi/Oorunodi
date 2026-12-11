import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Compass, Landmark, MapPin, UtensilsCrossed } from "lucide-react";

import { Container } from "@/components/common/Container";
import { EmptyState } from "@/components/common/EmptyState";
import {
  PublicBusinessCard,
  PublicCategoryCard,
  PublicCultureCard,
  PublicDestinationCard,
  PublicEventCard,
} from "@/components/public/TourismCards";
import { TourismMapWrapper } from "@/components/public/TourismMapWrapper";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getPublicDistrictDetail } from "@/services/public.service";
import type { PublicMapMarker } from "@/types/public";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const district = await getPublicDistrictDetail(slug);
  if (!district) {
    return { title: "District Not Found" };
  }
  return {
    title: `${district.name} District Tourism`,
    description:
      district.overview ??
      `Explore tourist destinations, local culture, and verified businesses in ${district.name} district, Karnataka.`,
    alternates: { canonical: `/districts/${district.slug}` },
  };
}

export default async function DistrictDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const district = await getPublicDistrictDetail(slug);
  if (!district) {
    notFound();
  }

  const mapMarkers: PublicMapMarker[] = [
    ...district.destinations
      .filter((d) => d.latitude !== null && d.longitude !== null)
      .map((d) => ({
        marker_type: "destination" as const,
        id: d.id,
        slug: d.slug,
        title: d.name,
        title_kn: d.name_kn,
        district_name: district.name,
        district_slug: district.slug,
        category: d.tourism_types[0] ?? "Destination",
        latitude: d.latitude!,
        longitude: d.longitude!,
        href: `/destinations/${d.slug}`,
      })),
  ];

  if (mapMarkers.length === 0 && district.latitude !== null && district.longitude !== null) {
    mapMarkers.push({
      marker_type: "destination",
      id: district.id,
      slug: district.slug,
      title: `${district.name} District`,
      title_kn: district.name_kn,
      district_name: district.name,
      district_slug: district.slug,
      category: district.region ?? "District",
      latitude: district.latitude,
      longitude: district.longitude,
      href: `/districts/${district.slug}`,
    });
  }

  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-12">
        <div className="space-y-4">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Districts", href: "/districts" },
              { label: district.name },
            ]}
          />

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                {district.region && <Badge variant="forest">{district.region}</Badge>}
                <Badge variant="neutral">Code: {district.code}</Badge>
                {district.is_featured && <Badge variant="gold">Pilot District</Badge>}
              </div>
              <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">
                {district.name} District
              </h1>
              {district.name_kn && (
                <p lang="kn" className="font-kannada text-lg font-semibold text-forest">
                  {district.name_kn}
                </p>
              )}
              <p className="text-base leading-relaxed text-secondary-ink">
                {district.overview || "District overview information is being expanded."}
              </p>

              {district.taluks.length > 0 && (
                <div className="space-y-2 pt-2">
                  <p className="text-xs font-bold tracking-wide text-secondary-ink uppercase">
                    Taluks in {district.name}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {district.taluks.map((t) => (
                      <Link
                        key={t.id}
                        href={`/destinations?district=${district.slug}&taluk_id=${t.id}`}
                        className="rounded-xl border border-border bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-secondary"
                      >
                        {t.name} {t.name_kn ? `(${t.name_kn})` : ""}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-5">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-3xl border border-border bg-deep-green ooru-card-elevated">
                {district.cover_image_url ? (
                  <Image
                    src={district.cover_image_url}
                    alt={`${district.name} district, Karnataka`}
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 42vw"
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full flex-col justify-between p-6 text-white">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold">
                      <MapPin className="size-4" />
                      Karnataka, India
                    </span>
                    <div>
                      <p className="font-display text-2xl font-bold">{district.name}</p>
                      {district.name_kn && (
                        <p lang="kn" className="font-kannada text-base text-gold">
                          {district.name_kn}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
              {district.image_attribution && (
                <p className="mt-2 text-[11px] text-secondary-ink">{district.image_attribution}</p>
              )}
            </div>
          </div>
        </div>

        {/* Historical, Geographical, Culture, Food & Crafts Cards */}
        <section className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Landmark className="size-4 text-forest" />
                Historical Background
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              {district.historical_background || "Information not available."}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Compass className="size-4 text-coastal" />
                Geography
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              {district.geographical_info || "Information not available."}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <UtensilsCrossed className="size-4 text-sunset" />
                Traditional Food
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              {district.traditional_food || "Information not available."}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <MapPin className="size-4 text-gold" />
                Culture &amp; Handicrafts
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-secondary-ink">
              <p>{district.culture_summary || "Information not available."}</p>
              {district.local_handicrafts && (
                <p className="text-xs font-medium text-ink">Crafts: {district.local_handicrafts}</p>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Major Tourist Destinations */}
        <section className="space-y-5">
          <h2 className="font-display text-2xl font-bold text-ink">
            Tourist Destinations in {district.name}
          </h2>
          {district.destinations.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {district.destinations.map((dest) => (
                <PublicDestinationCard key={dest.id} destination={dest} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No published destinations recorded yet for this district"
              description="Verified destinations for this district will appear here as district content expands."
            />
          )}
        </section>

        {/* Map Location */}
        {mapMarkers.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-ink">
              {district.name} Tourism Map
            </h2>
            <TourismMapWrapper markers={mapMarkers} heightClass="h-[360px]" />
          </section>
        )}

        {/* Published Local Businesses */}
        <section className="space-y-5">
          <h2 className="font-display text-2xl font-bold text-ink">
            Verified Local Businesses in {district.name}
          </h2>
          {district.businesses.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {district.businesses.map((biz) => (
                <PublicBusinessCard key={biz.id} business={biz} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No verified businesses published in this district yet"
              description="Only approved local tourism businesses appear publicly. Partner onboarding opens in Phase 4."
            />
          )}
        </section>

        {/* Culture & Events */}
        {(district.culture_highlights.length > 0 || district.events.length > 0) && (
          <section className="space-y-6">
            <h2 className="font-display text-2xl font-bold text-ink">
              Culture &amp; Events in {district.name}
            </h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {district.culture_highlights.map((c) => (
                <PublicCultureCard key={c.id} item={c} />
              ))}
              {district.events.map((ev) => (
                <PublicEventCard key={ev.id} event={ev} />
              ))}
            </div>
          </section>
        )}

        {/* Service Categories */}
        <section className="space-y-5">
          <h2 className="font-display text-2xl font-bold text-ink">
            Available Tourism Service Categories
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {district.available_categories.map((cat) => (
              <PublicCategoryCard key={cat.slug} category={cat} />
            ))}
          </div>
        </section>

        {district.source_reference && (
          <p className="border-t border-border pt-4 text-xs text-secondary-ink">
            <strong>Source reference:</strong> {district.source_reference}
          </p>
        )}
      </Container>
    </div>
  );
}
