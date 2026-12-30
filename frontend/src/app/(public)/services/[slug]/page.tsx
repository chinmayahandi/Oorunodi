import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  BadgeCheck,
  Calendar,
  Check,
  Clock,
  ExternalLink,
  MapPin,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";

import { Container } from "@/components/common/Container";
import { SaveToggleButton } from "@/components/public/SaveToggleButton";
import { ServiceActionSidebar } from "@/components/public/ServiceActionSidebar";
import { ServicePhotoGallery } from "@/components/public/ServicePhotoGallery";
import {
  PublicDestinationCard,
  PublicServiceCard,
} from "@/components/public/TourismCards";
import { TourismMapWrapper } from "@/components/public/TourismMapWrapper";
import { ReviewsSection } from "@/components/reviews/ReviewsSection";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CATEGORY_EXPERIENCE_MAP } from "@/constants/category-filters";
import { formatPaiseToInr } from "@/lib/i18n";
import { getPublicServiceDetail } from "@/services/public.service";
import type { PublicMapMarker } from "@/types/public";

export const revalidate = 180;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const service = await getPublicServiceDetail(slug);
  if (!service) return { title: "Service Not Found" };
  return {
    title: `${service.title} — ${service.category_name ?? service.category_slug}`,
    description: service.summary ?? service.description ?? undefined,
    alternates: { canonical: `/services/${service.slug}` },
  };
}

function formatDetailValue(val: unknown): string {
  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (Array.isArray(val)) return val.join(", ") || "Not specified";
  if (val === null || val === undefined || val === "") return "Not specified";
  return String(val);
}

export default async function ServiceDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const service = await getPublicServiceDetail(slug);
  if (!service) {
    notFound();
  }

  const labelsMap = CATEGORY_EXPERIENCE_MAP[service.category_slug]?.detailLabels ?? {};
  const locationText =
    [service.location_label, service.locality, service.district_name].filter(Boolean).join(", ") ||
    "Karnataka";

  const hasCoordinates =
    service.latitude !== null &&
    service.latitude !== undefined &&
    service.longitude !== null &&
    service.longitude !== undefined;

  const mapMarkers: PublicMapMarker[] = hasCoordinates
    ? [
        {
          marker_type: "service",
          id: service.id,
          slug: service.slug,
          title: service.title,
          title_kn: service.title_kn,
          district_name: service.district_name,
          district_slug: service.district_slug,
          category: service.category_name ?? service.category_slug,
          latitude: service.latitude!,
          longitude: service.longitude!,
          starting_price_paise: service.starting_price_paise,
          average_rating: service.average_rating,
          review_count: service.review_count,
          href: `/services/${service.slug}`,
        },
      ]
    : [];

  const directionsHref = hasCoordinates
    ? `https://www.google.com/maps/search/?api=1&query=${service.latitude},${service.longitude}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${service.title} ${locationText}`
      )}`;

  return (
    <div className="min-h-screen bg-[#FAF7F0] py-8 pb-28 sm:py-12 lg:pb-16">
      <Container size="wide" className="space-y-10">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            {
              label: service.category_name ?? service.category_slug,
              href: `/categories/${service.category_slug}`,
            },
            { label: service.title },
          ]}
        />

        {/* Desktop Split: Left Content (8 cols) + Right Sticky Action Card (4 cols) */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left Main Content */}
          <div className="space-y-6 lg:col-span-8">
            <ServicePhotoGallery
              title={service.title}
              primaryImageUrl={service.primary_image_url}
              images={service.images}
            />

            {/* Header Block */}
            <div className="space-y-3 rounded-3xl border border-[#DFD8CA] bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="gold">{service.category_name ?? service.category_slug}</Badge>
                {service.business_verified && (
                  <Badge variant="forest">
                    <BadgeCheck className="size-3" />
                    Verified Business
                  </Badge>
                )}
                {service.average_rating != null && (service.review_count ?? 0) > 0 && (
                  <Badge variant="neutral">
                    {service.average_rating.toFixed(1)} ★ ({service.review_count})
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-start justify-between gap-3">
                <h1 className="font-display text-2xl font-bold text-[#172B24] sm:text-3xl">
                  {service.title}
                </h1>
                <SaveToggleButton
                  itemType="service"
                  itemId={service.id}
                  itemTitle={service.title}
                  variant="button"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 text-sm text-[#5C7065]">
                {service.business_name && service.business_slug && (
                  <Link
                    href={`/businesses/${service.business_slug}`}
                    className="font-semibold text-[#0E5B37] hover:underline"
                  >
                    {service.business_name}
                  </Link>
                )}
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-4 text-[#126B45]" />
                  {locationText}
                </span>
              </div>

              {(service.description || service.summary) && (
                <p className="border-t border-[#EDE8D8] pt-3 text-sm leading-relaxed text-[#35473E] sm:text-base">
                  {service.description || service.summary}
                </p>
              )}
            </div>

            {/* Highlights: Included / Excluded */}
            {((service.included_items && service.included_items.length > 0) ||
              (service.excluded_items && service.excluded_items.length > 0)) && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {service.included_items && service.included_items.length > 0 && (
                  <Card className="border-[#DFD8CA] bg-white">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm text-[#064E3B]">What&apos;s Included</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-1.5 text-xs text-[#35473E]">
                      {service.included_items.map((item) => (
                        <p key={item} className="flex items-start gap-2">
                          <Check className="mt-0.5 size-3.5 shrink-0 text-[#126B45]" />
                          <span>{item}</span>
                        </p>
                      ))}
                    </CardContent>
                  </Card>
                )}
                {service.excluded_items && service.excluded_items.length > 0 && (
                  <Card className="border-[#DFD8CA] bg-white">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm text-[#172B24]">Excluded / Important Notes</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-1.5 text-xs text-[#5C7065]">
                      {service.excluded_items.map((item) => (
                        <p key={item} className="flex items-start gap-2">
                          <X className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                          <span>{item}</span>
                        </p>
                      ))}
                    </CardContent>
                  </Card>
                )}
              </div>
            )}

            {/* Facilities & Amenities */}
            {service.amenities.length > 0 && (
              <Card className="border-[#DFD8CA] bg-white">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Sparkles className="size-4 text-[#126B45]" />
                    Facilities &amp; Amenities
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                  {service.amenities.map((am) => (
                    <Badge key={am.amenity_key} variant="neutral" className="text-xs">
                      {am.amenity_label}
                    </Badge>
                  ))}
                </CardContent>
              </Card>
            )}

            {/* Category-Specific Details & Options */}
            {Object.keys(service.category_details).length > 0 && (
              <Card className="border-[#DFD8CA] bg-white">
                <CardHeader>
                  <CardTitle className="text-base">
                    {service.category_name ?? service.category_slug} Specifications
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {Object.entries(service.category_details).map(([key, val]) => {
                    if (val === null || val === undefined || val === "") return null;
                    if (Array.isArray(val) && val.length === 0) return null;
                    return (
                      <div key={key} className="rounded-xl border border-[#EDE8D8] bg-[#FAF7F0] p-3">
                        <p className="text-[11px] font-semibold text-[#5C7065] uppercase">
                          {labelsMap[key] ?? key.replace(/_/g, " ")}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-[#172B24]">
                          {formatDetailValue(val)}
                        </p>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            )}

            {/* Available Rate Options & Seasonal Schedule */}
            {service.pricing.length > 0 && (
              <Card className="border-[#DFD8CA] bg-white">
                <CardHeader>
                  <CardTitle className="text-base">Available Options &amp; INR Rates</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {service.pricing.map((tier) => {
                    const finalPaise = tier.discounted_amount_paise ?? tier.base_amount_paise;
                    const hasDiscount = Boolean(tier.discount_percent && tier.discount_percent > 0);
                    return (
                      <div
                        key={tier.id}
                        className="flex items-center justify-between rounded-xl border border-[#EDE8D8] bg-[#FAF7F0] px-4 py-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#172B24]">{tier.pricing_label}</p>
                          <p className="text-xs text-[#5C7065]">
                            {tier.unit_type.replace(/_/g, " ")}
                            {tier.max_participants
                              ? ` · ${tier.min_participants ?? 1}–${tier.max_participants} guests`
                              : ""}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-base font-bold text-[#064E3B]">
                            {formatPaiseToInr(finalPaise)}
                          </p>
                          {hasDiscount && (
                            <div className="flex items-center justify-end gap-1.5 text-[11px]">
                              <span className="text-slate-400 line-through">
                                {formatPaiseToInr(tier.base_amount_paise)}
                              </span>
                              <span className="font-semibold text-[#126B45]">
                                {tier.discount_percent}% OFF
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            )}

            {/* Schedule & Policies */}
            {(service.availability || service.cancellation_policy_summary) && (
              <Card className="border-[#DFD8CA] bg-white">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <ShieldCheck className="size-4 text-[#126B45]" />
                    Schedule &amp; Policies
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs text-[#35473E]">
                  {service.availability && (
                    <div className="space-y-1.5">
                      <p className="inline-flex items-center gap-1.5 font-semibold text-[#172B24]">
                        <Clock className="size-3.5 text-[#126B45]" />
                        Operating Hours: {service.availability.operating_start_time ?? "08:00"} –{" "}
                        {service.availability.operating_end_time ?? "20:00"} ({service.availability.timezone})
                      </p>
                      {service.availability.time_slots.length > 0 && (
                        <p className="inline-flex items-center gap-1.5 text-[#5C7065]">
                          <Calendar className="size-3.5" />
                          <span>
                            Sessions:{" "}
                            {service.availability.time_slots
                              .map((s) => `${s.slot_label} (${s.start_time}–${s.end_time})`)
                              .join(" · ")}
                          </span>
                        </p>
                      )}
                    </div>
                  )}
                  {service.cancellation_policy_summary && (
                    <p className="rounded-xl border border-[#DCE5DE] bg-[#EEF5F1] p-3 text-[#064E3B]">
                      <strong>Cancellation Policy:</strong> {service.cancellation_policy_summary}
                    </p>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Location Map & Directions */}
            <Card className="border-[#DFD8CA] bg-white">
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <MapPin className="size-4 text-[#126B45]" />
                  Location &amp; Directions
                </CardTitle>
                <Button variant="secondary" size="sm" asChild>
                  <a href={directionsHref} target="_blank" rel="noopener noreferrer">
                    Directions
                    <ExternalLink className="size-3.5" />
                  </a>
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-xs text-[#5C7065]">{locationText}</p>
                {mapMarkers.length > 0 && (
                  <TourismMapWrapper markers={mapMarkers} heightClass="h-[280px]" />
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right Sticky Action Card + Fixed Mobile Bar */}
          <div className="lg:col-span-4">
            <ServiceActionSidebar service={service} />
          </div>
        </div>

        {/* Genuine Customer Reviews */}
        <ReviewsSection
          entityType="service"
          entityId={service.id}
          initialReviews={service.reviews}
          initialAverage={service.average_rating}
          initialCount={service.review_count}
        />

        {service.related_services.length > 0 && (
          <section className="space-y-5">
            <h2 className="font-display text-2xl font-bold text-[#172B24]">Related Services</h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {service.related_services.map((rel) => (
                <PublicServiceCard key={rel.id} service={rel} />
              ))}
            </div>
          </section>
        )}

        {service.nearby_destinations.length > 0 && (
          <section className="space-y-5">
            <h2 className="font-display text-2xl font-bold text-[#172B24]">Nearby Destinations</h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {service.nearby_destinations.map((d) => (
                <PublicDestinationCard key={d.id} destination={d} />
              ))}
            </div>
          </section>
        )}
      </Container>
    </div>
  );
}
