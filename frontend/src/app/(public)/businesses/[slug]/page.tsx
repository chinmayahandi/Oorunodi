import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, Mail, MapPin, Phone, Star } from "lucide-react";

import { Container } from "@/components/common/Container";
import { EmptyState } from "@/components/common/EmptyState";
import { PublicServiceCard } from "@/components/public/TourismCards";
import { TourismMapWrapper } from "@/components/public/TourismMapWrapper";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card, CardContent } from "@/components/ui/card";
import { getPublicBusinessDetail } from "@/services/public.service";
import type { PublicMapMarker } from "@/types/public";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const business = await getPublicBusinessDetail(slug);
  if (!business) return { title: "Business Not Found" };
  return {
    title: `${business.business_name} — Verified Karnataka Tourism Partner`,
    description: business.description ?? undefined,
    alternates: { canonical: `/businesses/${business.slug}` },
  };
}

export default async function BusinessDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const business = await getPublicBusinessDetail(slug);
  if (!business) {
    notFound();
  }

  const mapMarkers: PublicMapMarker[] =
    business.latitude !== null && business.longitude !== null
      ? [
          {
            marker_type: "business",
            id: business.id,
            slug: business.slug,
            title: business.business_name,
            title_kn: null,
            district_name: business.district_name,
            district_slug: business.district_slug,
            category: business.categories[0] ?? "Verified Business",
            latitude: business.latitude,
            longitude: business.longitude,
            href: `/businesses/${business.slug}`,
          },
        ]
      : [];

  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-12">
        <div className="space-y-4">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Local Businesses", href: "/businesses" },
              { label: business.business_name },
            ]}
          />

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="forest">
                  <BadgeCheck className="size-3" />
                  Verified Partner ({business.registration_ref})
                </Badge>
                {business.categories.map((c) => (
                  <Badge key={c} variant="gold" className="capitalize">
                    {c.replace("-", " ")}
                  </Badge>
                ))}
              </div>

              <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">
                {business.business_name}
              </h1>

              <p className="inline-flex items-center gap-1.5 text-sm text-secondary-ink">
                <MapPin className="size-4 text-forest" />
                {[business.locality, business.district_name].filter(Boolean).join(", ") ||
                  "Karnataka"}
              </p>

              {business.description && (
                <p className="text-base leading-relaxed text-secondary-ink">
                  {business.description}
                </p>
              )}

              <div className="flex flex-wrap gap-4 text-sm text-ink">
                {business.contact_email && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="size-4 text-forest" />
                    {business.contact_email}
                  </span>
                )}
                {business.contact_phone && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="size-4 text-forest" />
                    {business.contact_phone}
                  </span>
                )}
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-3xl border border-border bg-secondary ooru-card-elevated">
                {business.cover_image_url ? (
                  <Image
                    src={business.cover_image_url}
                    alt={business.business_name}
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 42vw"
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center p-6 text-lg font-bold text-forest">
                    {business.business_name}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <section className="space-y-5">
          <h2 className="font-display text-2xl font-bold text-ink">Published Services</h2>
          {business.services.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {business.services.map((svc) => (
                <PublicServiceCard key={svc.id} service={svc} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No published services listed yet"
              description="This verified business has not published individual services yet."
            />
          )}
        </section>

        {mapMarkers.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-ink">Business Location</h2>
            <TourismMapWrapper markers={mapMarkers} heightClass="h-[320px]" />
          </section>
        )}

        {business.reviews.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-ink">Published Reviews</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {business.reviews.map((rv) => (
                <Card key={rv.id}>
                  <CardContent className="space-y-1.5 p-5">
                    <span className="inline-flex items-center gap-1 text-sm font-bold text-ink">
                      <Star className="size-4 fill-gold text-gold" />
                      {rv.rating}/5
                    </span>
                    {rv.title && <p className="text-sm font-semibold text-ink">{rv.title}</p>}
                    {rv.comment && <p className="text-sm text-secondary-ink">{rv.comment}</p>}
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}

        <div className="border-t border-border pt-4">
          <Link href="/businesses" className="text-sm font-semibold text-forest hover:underline">
            &larr; Back to Local Business Directory
          </Link>
        </div>
      </Container>
    </div>
  );
}
