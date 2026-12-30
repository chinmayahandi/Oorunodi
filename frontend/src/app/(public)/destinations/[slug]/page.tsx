import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, Compass, Info, Landmark, MapPin, ShieldCheck, Ticket } from "lucide-react";

import { Container } from "@/components/common/Container";
import { RelatedServicesDiscovery } from "@/components/public/RelatedServicesDiscovery";
import {
  PublicBusinessCard,
  PublicCategoryCard,
  PublicDestinationCard,
} from "@/components/public/TourismCards";
import { SaveToggleButton } from "@/components/public/SaveToggleButton";
import { TourismMapWrapper } from "@/components/public/TourismMapWrapper";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import { optimizeCloudinaryUrl } from "@/lib/cloudinary-url";
import { getPublicCategories, getPublicDestinationDetail } from "@/services/public.service";
import type { PublicMapMarker } from "@/types/public";

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const destination = await getPublicDestinationDetail(slug);
  if (!destination) return { title: "Destination Not Found" };
  return {
    title: `${destination.name}${destination.district_name ? ` — ${destination.district_name}` : ""}`,
    description: destination.description,
    alternates: { canonical: `/destinations/${destination.slug}` },
    openGraph: destination.primary_image_url
      ? { images: [{ url: destination.primary_image_url, alt: destination.name }] }
      : undefined,
  };
}

export default async function DestinationDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [destination, categories] = await Promise.all([
    getPublicDestinationDetail(slug),
    getPublicCategories(),
  ]);

  if (!destination) {
    notFound();
  }

  const mapMarkers: PublicMapMarker[] = [
    ...(destination.latitude !== null && destination.longitude !== null
      ? [
          {
            marker_type: "destination" as const,
            id: destination.id,
            slug: destination.slug,
            title: destination.name,
            title_kn: destination.name_kn,
            district_name: destination.district_name,
            district_slug: destination.district_slug,
            category: destination.tourism_types[0] ?? "Destination",
            latitude: destination.latitude,
            longitude: destination.longitude,
            href: `/destinations/${destination.slug}`,
          },
        ]
      : []),
    ...(destination.attractions ?? [])
      .filter((a) => a.latitude !== null && a.longitude !== null)
      .map((a) => ({
        marker_type: "attraction" as const,
        id: a.id,
        slug: a.slug,
        title: a.name,
        title_kn: null,
        district_name: destination.district_name,
        district_slug: destination.district_slug,
        category: a.attraction_type.replace(/_/g, " "),
        latitude: a.latitude!,
        longitude: a.longitude!,
        href: `/attractions/${a.slug}`,
      })),
    ...(destination.nearby_service_items ?? [])
      .filter((item) => item.service.latitude != null && item.service.longitude != null)
      .slice(0, 12)
      .map((item) => ({
        marker_type: "service" as const,
        id: item.service.id,
        slug: item.service.slug,
        title: item.service.title,
        title_kn: item.service.title_kn,
        district_name: item.service.district_name,
        district_slug: item.service.district_slug,
        category: item.service.category_name ?? item.service.category_slug,
        latitude: item.service.latitude!,
        longitude: item.service.longitude!,
        starting_price_paise: item.service.starting_price_paise,
        href: `/services/${item.service.slug}`,
      })),
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "TouristAttraction",
    name: destination.name,
    description: destination.description,
    address: {
      "@type": "PostalAddress",
      addressLocality: destination.locality ?? destination.district_name ?? "Karnataka",
      addressRegion: "Karnataka",
      addressCountry: "IN",
    },
    ...(destination.latitude !== null && destination.longitude !== null
      ? {
          geo: {
            "@type": "GeoCoordinates",
            latitude: destination.latitude,
            longitude: destination.longitude,
          },
        }
      : {}),
  };

  return (
    <div className="py-10 sm:py-14">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Container className="space-y-12">
        <div className="space-y-4">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Destinations", href: "/destinations" },
              ...(destination.district_name && destination.district_slug
                ? [{ label: destination.district_name, href: `/districts/${destination.district_slug}` }]
                : []),
              { label: destination.name },
            ]}
          />

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              <div className="flex flex-wrap items-center gap-2">
                {destination.district_name && destination.district_slug && (
                  <Link href={`/districts/${destination.district_slug}`}>
                    <Badge variant="forest">
                      <MapPin className="size-3" />
                      {destination.district_name} District
                    </Badge>
                  </Link>
                )}
                {destination.tourism_types.map((t) => (
                  <Badge key={t} variant="gold" className="capitalize">
                    {t}
                  </Badge>
                ))}
              </div>

              <div className="flex flex-wrap items-start justify-between gap-3">
                <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">
                  {destination.name}
                </h1>
                <SaveToggleButton
                  itemType="destination"
                  itemId={destination.id}
                  itemTitle={destination.name}
                  variant="button"
                />
              </div>
              {destination.locality && (
                <p className="text-sm font-medium text-secondary-ink">{destination.locality}</p>
              )}
              <p className="text-base leading-relaxed text-secondary-ink">
                {destination.description}
              </p>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <Button variant="primary" size="sm" asChild>
                  <Link
                    href={`/trip-planner?${new URLSearchParams({
                      ...(destination.district_slug ? { district: destination.district_slug } : {}),
                      destination: destination.slug,
                    }).toString()}`}
                  >
                    <Compass className="size-4" />
                    Plan Trip to {destination.name}
                  </Link>
                </Button>
              </div>

              {(destination.attractions ?? []).length === 0 && destination.main_attractions.length > 0 && (
                <div className="space-y-2 pt-2">
                  <h2 className="text-xs font-bold tracking-wide text-secondary-ink uppercase">
                    Main Attractions
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {destination.main_attractions.map((item) => (
                      <span
                        key={item}
                        className="rounded-xl border border-border bg-white px-3 py-1.5 text-xs font-semibold text-ink"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-3 lg:col-span-6">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-3xl border border-border bg-deep-green ooru-card-elevated">
                {destination.primary_image_url ? (
                  <Image
                    src={
                      optimizeCloudinaryUrl(destination.primary_image_url, 1200) ??
                      destination.primary_image_url
                    }
                    alt={destination.primary_image_alt || destination.name}
                    fill
                    priority
                    fetchPriority="high"
                    sizes="(max-width: 1024px) 100vw, 48vw"
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center p-6 text-white">
                    <p className="font-display text-2xl font-bold">{destination.name}</p>
                  </div>
                )}
              </div>

              {destination.images.length > 1 && (
                <div className="grid grid-cols-3 gap-2">
                  {destination.images.slice(1, 4).map((img) => (
                    <div
                      key={img.id}
                      className="relative aspect-[16/10] overflow-hidden rounded-xl border border-border bg-muted"
                    >
                      <Image
                        src={optimizeCloudinaryUrl(img.secure_url, 600) ?? img.secure_url}
                        alt={img.alt_text || destination.name}
                        fill
                        loading="lazy"
                        sizes="180px"
                        className="object-cover"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Historical & Cultural Significance */}
        <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Landmark className="size-4 text-forest" />
                Historical Significance
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-secondary-ink">
              {destination.historical_info || "Information not available."}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <ShieldCheck className="size-4 text-sunset" />
                Cultural Significance
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-secondary-ink">
              {destination.cultural_info || "Information not available."}
            </CardContent>
          </Card>
        </section>

        {/* Honest Visitor Details (Never invented!) */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Clock className="size-4 text-forest" />
                Best Time to Visit
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              {destination.best_time_to_visit || "Information not available"}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Clock className="size-4 text-coastal" />
                Visiting Hours
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              {destination.visiting_hours || "Information not available"}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Ticket className="size-4 text-sunset" />
                Entry Fees
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              {destination.entry_fees || "Information not available"}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Info className="size-4 text-gold" />
                Accessibility
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-secondary-ink">
              {destination.accessibility_info || "Information not available"}
            </CardContent>
          </Card>
        </section>

        {destination.visitor_guidelines.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Visitor Guidelines</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-secondary-ink">
                {destination.visitor_guidelines.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {/* Tourist Attractions in this Destination */}
        {(destination.attractions ?? []).length > 0 && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl font-bold text-ink">
                  Tourist Attractions in {destination.name}
                </h2>
                <p className="text-xs text-secondary-ink">
                  Verified sights, viewpoints, temples, and monuments linked to {destination.name}.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {destination.attractions.map((attr) => (
                <Link
                  key={attr.id}
                  href={`/attractions/${attr.slug}`}
                  className="group flex flex-col justify-between rounded-2xl border border-border bg-white p-4 transition-colors hover:border-[#126B45]"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="neutral" className="capitalize">
                        {attr.attraction_type.replace(/_/g, " ")}
                      </Badge>
                      <span className="text-[11px] font-medium text-secondary-ink">
                        ~{attr.estimated_visit_minutes} min
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-ink group-hover:text-[#126B45]">
                      {attr.name}
                    </h3>
                    {attr.summary && (
                      <p className="line-clamp-2 text-xs text-secondary-ink">{attr.summary}</p>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-secondary-ink">
                    <span>{attr.visiting_hours || "Open hours not recorded"}</span>
                    <span className="font-semibold text-[#126B45]">Explore Attraction &rarr;</span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Map */}
        {mapMarkers.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-ink">Location Map</h2>
            <TourismMapWrapper markers={mapMarkers} heightClass="h-[340px]" />
          </section>
        )}

        {/* Automatic Related Services (8 Categories, Distance, Date Availability) */}
        <RelatedServicesDiscovery
          entityType="destination"
          slug={destination.slug}
          contextTitle={destination.name}
          initialItems={destination.nearby_service_items ?? []}
          initialByCategory={destination.nearby_services_by_category ?? {}}
        />

        {/* Nearby Destinations */}
        {destination.nearby_destinations.length > 0 && (
          <section className="space-y-5">
            <h2 className="font-display text-2xl font-bold text-ink">
              Nearby Destinations in {destination.district_name}
            </h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {destination.nearby_destinations.map((d) => (
                <PublicDestinationCard key={d.id} destination={d} />
              ))}
            </div>
          </section>
        )}

        {/* Nearby Verified Local Businesses */}
        {destination.nearby_businesses.length > 0 && (
          <section className="space-y-5">
            <h2 className="font-display text-2xl font-bold text-ink">
              Verified Local Businesses Nearby
            </h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {destination.nearby_businesses.map((biz) => (
                <PublicBusinessCard key={biz.id} business={biz} />
              ))}
            </div>
          </section>
        )}

        {/* Service Categories */}
        <section className="space-y-5">
          <h2 className="font-display text-2xl font-bold text-ink">
            Tourism Service Categories
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(categories.length > 0
              ? categories
              : SERVICE_CATEGORIES.map((c, idx) => ({
                  id: c.id,
                  slug: c.slug,
                  name: c.name,
                  name_kn: c.nameKn,
                  description: c.description,
                  icon_name: c.iconName,
                  display_order: idx + 1,
                  published_service_count: 0,
                }))
            ).map((cat) => (
              <PublicCategoryCard key={cat.slug} category={cat} />
            ))}
          </div>
        </section>

        {destination.source_references.length > 0 && (
          <p className="border-t border-border pt-4 text-xs text-secondary-ink">
            <strong>Sources:</strong> {destination.source_references.join(" · ")}
          </p>
        )}
      </Container>
    </div>
  );
}
