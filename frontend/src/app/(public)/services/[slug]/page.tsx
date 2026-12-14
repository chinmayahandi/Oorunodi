import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  BadgeCheck,
  Calendar,
  Check,
  Clock,
  MapPin,
  ShieldCheck,
  Star,
  X,
} from "lucide-react";

import { ServiceBookingForm } from "@/components/booking/ServiceBookingForm";
import { Container } from "@/components/common/Container";
import {
  PublicDestinationCard,
  PublicServiceCard,
} from "@/components/public/TourismCards";
import { SaveToggleButton } from "@/components/public/SaveToggleButton";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CATEGORY_EXPERIENCE_MAP } from "@/constants/category-filters";
import { formatPaiseToInr } from "@/lib/i18n";
import { getPublicServiceDetail } from "@/services/public.service";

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

  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-12">
        <div className="space-y-4">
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

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="gold">{service.category_name ?? service.category_slug}</Badge>
                {service.business_verified && (
                  <Badge variant="forest">
                    <BadgeCheck className="size-3" />
                    Verified Business
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-start justify-between gap-3">
                <h1 className="font-display text-3xl font-bold text-[#172B24] sm:text-4xl">
                  {service.title}
                </h1>
                <SaveToggleButton
                  itemType="service"
                  itemId={service.id}
                  itemTitle={service.title}
                  variant="button"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 text-sm text-secondary-ink">
                {service.business_name && service.business_slug && (
                  <Link
                    href={`/businesses/${service.business_slug}`}
                    className="font-semibold text-forest hover:underline"
                  >
                    {service.business_name}
                  </Link>
                )}
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-4" />
                  {[service.location_label, service.locality, service.district_name]
                    .filter(Boolean)
                    .join(", ") || "Karnataka"}
                </span>
              </div>

              <p className="text-base leading-relaxed text-secondary-ink">
                {service.description || service.summary}
              </p>

              {/* Included / Excluded Highlights */}
              {((service.included_items && service.included_items.length > 0) ||
                (service.excluded_items && service.excluded_items.length > 0)) && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {service.included_items && service.included_items.length > 0 && (
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm">Included</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-1.5 text-xs text-slate-700">
                        {service.included_items.map((item) => (
                          <p key={item} className="flex items-start gap-1.5">
                            <Check className="mt-0.5 size-3.5 shrink-0 text-[#126B45]" />
                            <span>{item}</span>
                          </p>
                        ))}
                      </CardContent>
                    </Card>
                  )}
                  {service.excluded_items && service.excluded_items.length > 0 && (
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm">Excluded / Notes</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-1.5 text-xs text-slate-600">
                        {service.excluded_items.map((item) => (
                          <p key={item} className="flex items-start gap-1.5">
                            <X className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                            <span>{item}</span>
                          </p>
                        ))}
                      </CardContent>
                    </Card>
                  )}
                </div>
              )}

              {/* Category-Specific Details */}
              {Object.keys(service.category_details).length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">
                      {service.category_name ?? service.category_slug} Specifications
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {Object.entries(service.category_details).map(([key, val]) => (
                      <div key={key} className="rounded-xl border border-border bg-cream/50 p-3">
                        <p className="text-[11px] font-semibold text-secondary-ink uppercase">
                          {labelsMap[key] ?? key.replace(/_/g, " ")}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-ink">
                          {formatDetailValue(val)}
                        </p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </div>

            <div className="space-y-4 lg:col-span-5">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-3xl border border-border bg-secondary ooru-card-elevated">
                {service.primary_image_url ? (
                  <Image
                    src={service.primary_image_url}
                    alt={service.title}
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 42vw"
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center p-6 text-lg font-bold text-forest">
                    {service.title}
                  </div>
                )}
              </div>

              {service.images.length > 1 && (
                <div className="grid grid-cols-4 gap-2">
                  {service.images.slice(0, 4).map((img) => (
                    <div
                      key={img.id}
                      className="relative aspect-square overflow-hidden rounded-xl border border-[#E2E8F0] bg-slate-100"
                    >
                      <Image
                        src={img.secure_url}
                        alt={img.alt_text ?? service.title}
                        fill
                        sizes="120px"
                        className="object-cover"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Verified Listing Summary */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Provider &amp; Published INR Rates</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {service.pricing.length > 0 ? (
                    <div className="space-y-2">
                      {service.pricing.map((tier) => {
                        const finalPaise = tier.discounted_amount_paise ?? tier.base_amount_paise;
                        const hasDiscount = Boolean(tier.discount_percent && tier.discount_percent > 0);
                        return (
                          <div
                            key={tier.id}
                            className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAF9] px-3.5 py-2.5"
                          >
                            <div>
                              <p className="text-sm font-semibold text-[#172B24]">
                                {tier.pricing_label}
                              </p>
                              <p className="text-xs text-[#64748B]">
                                {tier.unit_type.replace("_", " ")}
                                {tier.max_participants
                                  ? ` · ${tier.min_participants ?? 1}–${tier.max_participants} guests`
                                  : ""}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-base font-bold text-[#126B45]">
                                {formatPaiseToInr(finalPaise)}
                              </p>
                              {hasDiscount && (
                                <div className="flex items-center justify-end gap-1.5 text-[11px]">
                                  <span className="text-slate-400 line-through">
                                    {formatPaiseToInr(tier.base_amount_paise)}
                                  </span>
                                  <span className="font-semibold text-emerald-700">
                                    {tier.discount_percent}% OFF
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-[#64748B]">
                      Rates are provided directly by the verified local partner.
                    </p>
                  )}

                  {service.seasonal_pricing && service.seasonal_pricing.length > 0 && (
                    <div className="space-y-1.5 rounded-xl border border-[#E2E8F0] bg-white p-3 text-xs">
                      <p className="font-semibold text-[#172B24]">Seasonal Rates</p>
                      {service.seasonal_pricing.map((sp) => (
                        <div key={sp.id} className="flex items-center justify-between text-[#64748B]">
                          <span>
                            {sp.season_name} ({sp.start_date} – {sp.end_date})
                          </span>
                          <span className="font-semibold text-[#172B24]">
                            {formatPaiseToInr(sp.discounted_amount_paise ?? sp.price_paise)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {service.availability && (
                    <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-white p-3.5 text-xs">
                      <p className="inline-flex items-center gap-1.5 font-semibold text-[#172B24]">
                        <Calendar className="size-4 text-[#126B45]" />
                        Configured Availability ({service.availability.timezone})
                      </p>
                      {service.availability.is_temporarily_unavailable ? (
                        <p className="rounded-lg bg-amber-50 p-2 text-amber-900">
                          Temporarily unavailable
                          {service.availability.unavailability_reason
                            ? `: ${service.availability.unavailability_reason}`
                            : "."}
                        </p>
                      ) : (
                        <div className="space-y-1 text-[#64748B]">
                          <p className="inline-flex items-center gap-1.5">
                            <Clock className="size-3.5" />
                            <span>
                              Hours: {service.availability.operating_start_time ?? "08:00"} –{" "}
                              {service.availability.operating_end_time ?? "20:00"} IST · Capacity:{" "}
                              {service.availability.default_capacity}
                            </span>
                          </p>
                          {service.availability.time_slots.length > 0 && (
                            <p>
                              Sessions:{" "}
                              {service.availability.time_slots
                                .map((s) => `${s.slot_label} (${s.start_time}–${s.end_time})`)
                                .join(" · ")}
                            </p>
                          )}
                          {service.availability.blocked_dates.length > 0 && (
                            <p>
                              Blocked dates:{" "}
                              {service.availability.blocked_dates.slice(0, 5).join(", ")}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAF9] p-3.5 text-xs leading-relaxed text-[#64748B]">
                    <p className="inline-flex items-center gap-1.5 font-semibold text-[#172B24]">
                      <ShieldCheck className="size-4 text-[#126B45]" />
                      Verified Local Listing
                    </p>
                    <p className="mt-1">
                      View the partner&apos;s verified business profile for direct contact details
                      and location information.
                    </p>
                  </div>

                  {service.business_slug && (
                    <Button variant="primary" size="md" className="w-full" asChild>
                      <Link href={`/businesses/${service.business_slug}`}>
                        View Verified Provider
                      </Link>
                    </Button>
                  )}
                </CardContent>
              </Card>

              <ServiceBookingForm service={service} />
            </div>
          </div>
        </div>

        {/* Genuine Reviews (only when published reviews exist) */}
        {service.reviews.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-ink">Verified Customer Reviews</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {service.reviews.map((rv) => (
                <Card key={rv.id}>
                  <CardContent className="space-y-2 p-5">
                    <div className="flex items-center gap-1 text-sm font-bold text-ink">
                      <Star className="size-4 fill-gold text-gold" />
                      <span>{rv.rating}/5</span>
                    </div>
                    {rv.title && <p className="text-sm font-semibold text-ink">{rv.title}</p>}
                    {rv.comment && <p className="text-sm text-secondary-ink">{rv.comment}</p>}
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}

        {service.related_services.length > 0 && (
          <section className="space-y-5">
            <h2 className="font-display text-2xl font-bold text-ink">Related Services</h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {service.related_services.map((rel) => (
                <PublicServiceCard key={rel.id} service={rel} />
              ))}
            </div>
          </section>
        )}

        {service.nearby_destinations.length > 0 && (
          <section className="space-y-5">
            <h2 className="font-display text-2xl font-bold text-ink">Nearby Destinations</h2>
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
