import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, MapPin, ShieldCheck } from "lucide-react";

import { ServiceBookingForm } from "@/components/booking/ServiceBookingForm";
import { Container } from "@/components/common/Container";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { formatPaiseToInr } from "@/lib/i18n";
import { getPublicServiceDetail } from "@/services/public.service";

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const service = await getPublicServiceDetail(slug);
  if (!service) return { title: "Booking Not Found" };
  const isCrafts = service.category_slug === "handicrafts";
  return {
    title: `${isCrafts ? "Order" : "Book"} ${service.title}`,
    description: service.summary ?? undefined,
  };
}

export default async function ServiceBookPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const service = await getPublicServiceDetail(slug);
  if (!service) {
    notFound();
  }

  const isCrafts = service.category_slug === "handicrafts";
  const startingPaise =
    service.discounted_price_paise ??
    service.starting_price_paise ??
    service.pricing[0]?.discounted_amount_paise ??
    service.pricing[0]?.base_amount_paise ??
    null;

  return (
    <div className="min-h-screen bg-[#FAF7F0] py-8 pb-16 sm:py-12">
      <Container className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              {
                label: service.category_name ?? service.category_slug,
                href: `/categories/${service.category_slug}`,
              },
              { label: service.title, href: `/services/${service.slug}` },
              { label: isCrafts ? "Purchase" : "Book" },
            ]}
          />
          <Button variant="secondary" size="sm" asChild>
            <Link href={`/services/${service.slug}`}>
              <ArrowLeft className="size-3.5" />
              Back to Service Details
            </Link>
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left: Service Context Summary */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-3xl border border-[#DFD8CA] bg-white p-5 shadow-xs space-y-4">
              {service.primary_image_url && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={service.primary_image_url}
                  alt={service.title}
                  className="aspect-[16/10] w-full rounded-2xl border border-[#EDE8D8] object-cover"
                />
              )}

              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="gold">{service.category_name ?? service.category_slug}</Badge>
                  {service.business_verified && (
                    <Badge variant="forest">
                      <BadgeCheck className="size-3" />
                      Verified Partner
                    </Badge>
                  )}
                </div>
                <h1 className="font-display text-2xl font-bold text-[#172B24]">{service.title}</h1>
                <p className="text-xs font-medium text-[#5C7065]">
                  {service.business_name}
                  {" · "}
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3" />
                    {[service.locality, service.district_name].filter(Boolean).join(", ") ||
                      "Karnataka"}
                  </span>
                </p>
              </div>

              {startingPaise !== null && (
                <div className="rounded-2xl border border-[#EDE8D8] bg-[#FAF7F0] px-4 py-3 text-xs">
                  <p className="text-[#5C7065]">Base published rate</p>
                  <p className="mt-0.5 text-lg font-bold text-[#064E3B]">
                    {formatPaiseToInr(startingPaise)}{" "}
                    <span className="text-xs font-normal text-[#5C7065]">
                      / {(service.pricing_unit ?? "per_person").replace(/_/g, " ")}
                    </span>
                  </p>
                </div>
              )}

              {service.cancellation_policy_summary && (
                <div className="flex items-start gap-2 rounded-2xl border border-[#DCE5DE] bg-[#EEF5F1] p-3 text-xs text-[#064E3B]">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#126B45]" />
                  <span>{service.cancellation_policy_summary}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right: Interactive Category-Specific Calendar, Selectors, Live Quote & Checkout */}
          <div className="lg:col-span-7">
            <ServiceBookingForm service={service} />
          </div>
        </div>
      </Container>
    </div>
  );
}
