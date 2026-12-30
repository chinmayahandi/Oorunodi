import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, Compass, Info, MapPin, Navigation, Ticket } from "lucide-react";

import { Container } from "@/components/common/Container";
import { RelatedServicesDiscovery } from "@/components/public/RelatedServicesDiscovery";
import { PublicDestinationCard } from "@/components/public/TourismCards";
import { TourismMapWrapper } from "@/components/public/TourismMapWrapper";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { optimizeCloudinaryUrl } from "@/lib/cloudinary-url";
import { getPublicAttractionDetail } from "@/services/public.service";
import type { PublicMapMarker } from "@/types/public";

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const attraction = await getPublicAttractionDetail(slug);
  if (!attraction) {
    return { title: "Attraction Not Found" };
  }
  return {
    title: `${attraction.name}${attraction.destination_name ? ` — ${attraction.destination_name}` : ""}`,
    description:
      attraction.summary ||
      attraction.description ||
      `Explore ${attraction.name} in ${attraction.district_name || "Karnataka"} with verified timings, entry info, and nearby services.`,
    alternates: { canonical: `/attractions/${attraction.slug}` },
  };
}

export default async function AttractionDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const attraction = await getPublicAttractionDetail(slug);
  if (!attraction) {
    notFound();
  }

  const mapMarkers: PublicMapMarker[] = [];
  if (attraction.latitude !== null && attraction.longitude !== null) {
    mapMarkers.push({
      marker_type: "attraction",
      id: attraction.id,
      slug: attraction.slug,
      title: attraction.name,
      title_kn: null,
      district_name: attraction.district_name,
      district_slug: attraction.district_slug,
      category: attraction.attraction_type.replace(/_/g, " "),
      latitude: attraction.latitude,
      longitude: attraction.longitude,
      location_verified: true,
      href: `/attractions/${attraction.slug}`,
    });
  }
  for (const near of attraction.nearby_attractions) {
    if (near.latitude !== null && near.longitude !== null) {
      mapMarkers.push({
        marker_type: "attraction",
        id: near.id,
        slug: near.slug,
        title: near.name,
        title_kn: null,
        district_name: near.district_name,
        district_slug: near.district_slug,
        category: near.attraction_type.replace(/_/g, " "),
        latitude: near.latitude,
        longitude: near.longitude,
        href: `/attractions/${near.slug}`,
      });
    }
  }
  for (const item of attraction.nearby_service_items.slice(0, 12)) {
    const svc = item.service;
    if (svc.latitude != null && svc.longitude != null) {
      mapMarkers.push({
        marker_type: "service",
        id: svc.id,
        slug: svc.slug,
        title: svc.title,
        title_kn: svc.title_kn,
        district_name: svc.district_name,
        district_slug: svc.district_slug,
        category: svc.category_name ?? svc.category_slug,
        latitude: svc.latitude,
        longitude: svc.longitude,
        starting_price_paise: svc.starting_price_paise,
        href: `/services/${svc.slug}`,
      });
    }
  }

  const breadcrumbItems = [
    { label: "Home", href: "/" },
    ...(attraction.district_name && attraction.district_slug
      ? [{ label: attraction.district_name, href: `/districts/${attraction.district_slug}` }]
      : []),
    ...(attraction.destination_name && attraction.destination_slug
      ? [{ label: attraction.destination_name, href: `/destinations/${attraction.destination_slug}` }]
      : []),
    { label: attraction.name },
  ];

  const plannerHref = `/trip-planner?${new URLSearchParams({
    ...(attraction.district_slug ? { district: attraction.district_slug } : {}),
    ...(attraction.destination_slug ? { destination: attraction.destination_slug } : {}),
  }).toString()}`;

  return (
    <div className="py-8 sm:py-12">
      <Container className="space-y-10">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Breadcrumbs items={breadcrumbItems} />
            {attraction.destination_slug && (
              <Button variant="secondary" size="sm" asChild>
                <Link href={`/destinations/${attraction.destination_slug}`}>
                  <ArrowLeft className="size-3.5" />
                  Back to {attraction.destination_name || "Destination"}
                </Link>
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="forest" className="capitalize">
                  {attraction.attraction_type.replace(/_/g, " ")}
                </Badge>
                {attraction.district_name && attraction.district_slug && (
                  <Link href={`/districts/${attraction.district_slug}`}>
                    <Badge variant="neutral">
                      <MapPin className="size-3" />
                      {attraction.district_name} District
                    </Badge>
                  </Link>
                )}
                {attraction.is_featured && <Badge variant="gold">Featured Attraction</Badge>}
              </div>

              <h1 className="font-display text-3xl font-bold text-[#172B24] sm:text-4xl">
                {attraction.name}
              </h1>

              {attraction.summary && (
                <p className="text-base font-medium text-[#126B45]">{attraction.summary}</p>
              )}

              <p className="text-base leading-relaxed text-[#64748B]">
                {attraction.description || "Verified attraction overview is available on OoruNodi."}
              </p>

              <div className="flex flex-wrap gap-3 pt-1">
                <Button variant="primary" size="sm" asChild>
                  <Link href={plannerHref}>
                    <Compass className="size-4" />
                    Add to Karnataka Trip Plan
                  </Link>
                </Button>
                {attraction.latitude !== null && attraction.longitude !== null && (
                  <Button variant="secondary" size="sm" asChild>
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${attraction.latitude}&mlon=${attraction.longitude}#map=15/${attraction.latitude}/${attraction.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Navigation className="size-3.5" />
                      Open Coordinates
                    </a>
                  </Button>
                )}
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-3xl border border-[#E2E8F0] bg-[#064E3B] shadow-sm">
                {attraction.image_url ? (
                  <Image
                    src={optimizeCloudinaryUrl(attraction.image_url, 1200) ?? attraction.image_url}
                    alt={attraction.name}
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 42vw"
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full flex-col justify-between p-6 text-white">
                    <span className="text-xs font-semibold text-[#F5B700]">
                      {attraction.destination_name || "Karnataka"}
                    </span>
                    <p className="font-display text-2xl font-bold">{attraction.name}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Visitor Facts Grid */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Clock className="size-4 text-[#126B45]" />
                Visiting Hours
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-[#64748B]">
              {attraction.visiting_hours || "Visiting hours not yet recorded"}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Ticket className="size-4 text-[#F5B700]" />
                Entry Fees
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-[#64748B]">
              {attraction.entry_fees || "Entry fee details not yet recorded"}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Compass className="size-4 text-[#126B45]" />
                Suggested Visit Duration
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-[#64748B]">
              ~{attraction.estimated_visit_minutes} minutes
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Info className="size-4 text-[#64748B]" />
                Accessibility
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-[#64748B]">
              {attraction.accessibility_info || "Information not available"}
            </CardContent>
          </Card>
        </section>

        {attraction.visitor_tips.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Visitor Notes &amp; Tips</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-[#64748B]">
                {attraction.visitor_tips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {/* Map */}
        {mapMarkers.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-[#172B24]">
              Attraction &amp; Nearby Services Map
            </h2>
            <TourismMapWrapper markers={mapMarkers} heightClass="h-[340px]" />
          </section>
        )}

        {/* Automatic Related Services (8 Categories, Distance, Live Availability) */}
        <RelatedServicesDiscovery
          entityType="attraction"
          slug={attraction.slug}
          contextTitle={attraction.name}
          initialItems={attraction.nearby_service_items ?? []}
          initialByCategory={attraction.nearby_services_by_category ?? {}}
        />

        {/* Nearby Tourist Attractions */}
        {attraction.nearby_attractions.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-[#172B24]">
              Nearby Tourist Attractions
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {attraction.nearby_attractions.map((near) => (
                <Link
                  key={near.id}
                  href={`/attractions/${near.slug}`}
                  className="group rounded-2xl border border-[#E2E8F0] bg-white p-4 transition-colors hover:border-[#126B45]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Badge variant="neutral" className="mb-1.5 capitalize">
                        {near.attraction_type.replace(/_/g, " ")}
                      </Badge>
                      <h3 className="font-display text-base font-bold text-[#172B24] group-hover:text-[#126B45]">
                        {near.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-[#64748B]">
                        {near.destination_name || attraction.district_name}
                      </p>
                    </div>
                  </div>
                  {near.visiting_hours && (
                    <p className="mt-2 text-xs text-[#126B45]">Hours: {near.visiting_hours}</p>
                  )}
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Nearby Destinations */}
        {attraction.nearby_destinations.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-[#172B24]">
              Nearby Destinations in {attraction.district_name}
            </h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {attraction.nearby_destinations.map((dest) => (
                <PublicDestinationCard key={dest.id} destination={dest} />
              ))}
            </div>
          </section>
        )}
      </Container>
    </div>
  );
}
