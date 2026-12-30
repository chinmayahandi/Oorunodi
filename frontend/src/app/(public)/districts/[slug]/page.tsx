import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Compass, Landmark, MapPin, UtensilsCrossed } from "lucide-react";

import { Container } from "@/components/common/Container";
import { EmptyState } from "@/components/common/EmptyState";
import { DistrictServicesBrowser } from "@/components/public/DistrictServicesBrowser";
import {
  PublicBusinessCard,
  PublicCultureCard,
  PublicDestinationCard,
  PublicEventCard,
} from "@/components/public/TourismCards";
import { TourismMapWrapper } from "@/components/public/TourismMapWrapper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { optimizeCloudinaryUrl } from "@/lib/cloudinary-url";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getPublicDistrictDetail, getPublicServices } from "@/services/public.service";
import type { PublicMapMarker } from "@/types/public";

export const revalidate = 60;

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
  const [district, servicesData] = await Promise.all([
    getPublicDistrictDetail(slug),
    getPublicServices({ district: slug, page: 1, page_size: 48 }),
  ]);
  if (!district) {
    notFound();
  }

  const districtServices = servicesData?.items ?? [];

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
    ...(district.attractions ?? [])
      .filter((a) => a.latitude !== null && a.longitude !== null)
      .map((a) => ({
        marker_type: "attraction" as const,
        id: a.id,
        slug: a.slug,
        title: a.name,
        title_kn: null,
        district_name: district.name,
        district_slug: district.slug,
        category: a.attraction_type.replace(/_/g, " "),
        latitude: a.latitude!,
        longitude: a.longitude!,
        href: `/attractions/${a.slug}`,
      })),
    ...districtServices
      .filter((s) => s.latitude !== null && s.latitude !== undefined && s.longitude !== null && s.longitude !== undefined)
      .map((s) => ({
        marker_type: "service" as const,
        id: s.id,
        slug: s.slug,
        title: s.title,
        title_kn: s.title_kn,
        district_name: district.name,
        district_slug: district.slug,
        category: s.category_name ?? s.category_slug,
        latitude: s.latitude!,
        longitude: s.longitude!,
        starting_price_paise: s.starting_price_paise,
        average_rating: s.average_rating,
        review_count: s.review_count,
        href: `/services/${s.slug}`,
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Breadcrumbs
              items={[
                { label: "Home", href: "/" },
                { label: "Karnataka Map", href: "/#local-partners" },
                { label: district.name },
              ]}
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm" asChild>
                <Link href={`/trip-planner?district=${district.slug}`}>
                  <Compass className="size-3.5" />
                  Plan Trip in {district.name}
                </Link>
              </Button>
              <Button variant="secondary" size="sm" asChild>
                <Link href="/#local-partners">
                  <ArrowLeft className="size-3.5" />
                  Back to Karnataka District Map
                </Link>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                {district.region && <Badge variant="forest">{district.region}</Badge>}
                <Badge variant="neutral">Code: {district.code}</Badge>
                {district.is_featured && <Badge variant="gold">Featured District</Badge>}
              </div>
              <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">
                {district.name} District
              </h1>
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
                        {t.name}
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
                    src={
                      optimizeCloudinaryUrl(district.cover_image_url, 1200) ??
                      district.cover_image_url
                    }
                    alt={`${district.name} district, Karnataka`}
                    fill
                    priority
                    fetchPriority="high"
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
                Historical &amp; Heritage Places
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

        {/* Popular Tourist Destinations */}
        <section className="space-y-5">
          <h2 className="font-display text-2xl font-bold text-ink">
            Popular Tourist Destinations in {district.name}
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

        {/* Published Tourist Attractions in District */}
        {(district.attractions ?? []).length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-ink">
              Tourist Attractions in {district.name}
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(district.attractions ?? []).map((attr) => (
                <Link
                  key={attr.id}
                  href={`/attractions/${attr.slug}`}
                  className="group flex flex-col justify-between rounded-2xl border border-border bg-white p-4 transition-colors hover:border-[#126B45]"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="neutral" className="capitalize">
                        {attr.attraction_type.replace(/_/g, " ")}
                      </Badge>
                      {attr.destination_name && (
                        <span className="text-[11px] font-medium text-secondary-ink">
                          {attr.destination_name}
                        </span>
                      )}
                    </div>
                    <h3 className="font-display text-base font-bold text-ink group-hover:text-[#126B45]">
                      {attr.name}
                    </h3>
                    {attr.summary && (
                      <p className="line-clamp-2 text-xs text-secondary-ink">{attr.summary}</p>
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-secondary-ink">
                    <span>{attr.visiting_hours || "Hours not listed"}</span>
                    <span className="font-semibold text-[#126B45]">View Details &rarr;</span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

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
              title="No local partners are currently available in this district."
              description="Verified hospitality, guide, food, and heritage businesses in this district will appear here once approved."
            />
          )}
        </section>

        {/* Available Tourism Services Organized by the 8 Categories */}
        <section className="space-y-5">
          <h2 className="font-display text-2xl font-bold text-ink">
            Available Tourism Services in {district.name}
          </h2>
          <DistrictServicesBrowser
            districtName={district.name}
            services={districtServices}
          />
        </section>

        {/* Local Culture & Festivals */}
        {(district.culture_highlights.length > 0 || district.events.length > 0) && (
          <section className="space-y-6">
            <h2 className="font-display text-2xl font-bold text-ink">
              Local Culture &amp; Festivals in {district.name}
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

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
          <Button variant="secondary" size="sm" asChild>
            <Link href="/#local-partners">
              <ArrowLeft className="size-3.5" />
              Return to Karnataka District Map
            </Link>
          </Button>
          {district.source_reference && (
            <p className="text-xs text-secondary-ink">
              <strong>Source reference:</strong> {district.source_reference}
            </p>
          )}
        </div>
      </Container>
    </div>
  );
}
