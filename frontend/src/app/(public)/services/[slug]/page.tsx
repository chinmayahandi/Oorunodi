import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, CalendarClock, MapPin, Star } from "lucide-react";

import { Container } from "@/components/common/Container";
import {
  PublicDestinationCard,
  PublicServiceCard,
} from "@/components/public/TourismCards";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CATEGORY_EXPERIENCE_MAP } from "@/constants/category-filters";
import { formatPaiseToInr } from "@/lib/i18n";
import { getPublicServiceDetail } from "@/services/public.service";

export const dynamic = "force-dynamic";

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

              <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">
                {service.title}
              </h1>
              {service.title_kn && (
                <p lang="kn" className="font-kannada text-lg font-semibold text-forest">
                  {service.title_kn}
                </p>
              )}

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
                  {[service.locality, service.district_name].filter(Boolean).join(", ") ||
                    "Karnataka"}
                </span>
              </div>

              <p className="text-base leading-relaxed text-secondary-ink">
                {service.description || service.summary}
              </p>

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

              {/* Published Pricing + Honest Phase 7 Booking Notice */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Published Pricing</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {service.pricing.length > 0 ? (
                    <div className="space-y-2">
                      {service.pricing.map((tier) => (
                        <div
                          key={tier.id}
                          className="flex items-center justify-between rounded-xl border border-border bg-cream/60 px-3.5 py-2.5"
                        >
                          <div>
                            <p className="text-sm font-semibold text-ink">{tier.pricing_label}</p>
                            <p className="text-xs text-secondary-ink">
                              {tier.unit_type.replace("_", " ")}
                            </p>
                          </div>
                          <p className="text-base font-bold text-forest">
                            {formatPaiseToInr(tier.base_amount_paise)}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-secondary-ink">Pricing information not published.</p>
                  )}

                  <div className="rounded-xl border border-gold/50 bg-gold/12 p-3.5 text-xs leading-relaxed text-ink">
                    <p className="inline-flex items-center gap-1.5 font-semibold">
                      <CalendarClock className="size-4 text-forest" />
                      Online Bookings Launching Soon
                    </p>
                    <p className="mt-1 text-secondary-ink">
                      Direct online reservation requests and secure payments will be available here
                      soon.
                    </p>
                  </div>

                  {service.business_slug && (
                    <Button variant="secondary" size="md" className="w-full" asChild>
                      <Link href={`/businesses/${service.business_slug}`}>
                        View Provider Profile
                      </Link>
                    </Button>
                  )}
                </CardContent>
              </Card>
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
