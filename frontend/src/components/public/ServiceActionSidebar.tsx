"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CalendarCheck,
  Check,
  Clock,
  Copy,
  Phone,
  Share2,
  ShieldCheck,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { formatPaiseToInr } from "@/lib/i18n";
import type { PublicServiceDetail } from "@/types/public";

function normalizeTelHref(raw: string): string {
  return `tel:${raw.replace(/[^\d+]/g, "")}`;
}

export function ServiceActionSidebar({ service }: { service: PublicServiceDetail }) {
  const { toast } = useToast();
  const [copiedPhone, setCopiedPhone] = useState(false);

  const primaryTier = service.pricing[0] ?? null;
  const startingPaise =
    service.discounted_price_paise ??
    service.starting_price_paise ??
    primaryTier?.discounted_amount_paise ??
    primaryTier?.base_amount_paise ??
    null;
  const originalPaise =
    service.starting_price_paise ?? primaryTier?.base_amount_paise ?? null;
  const hasDiscount = Boolean(
    service.discount_percent &&
      service.discount_percent > 0 &&
      originalPaise &&
      startingPaise &&
      startingPaise < originalPaise
  );

  const unitLabel = (service.pricing_unit ?? primaryTier?.unit_type ?? "per_person").replace(
    /_/g,
    " "
  );
  const isCrafts = service.category_slug === "handicrafts";
  const actionLabel = isCrafts ? "Buy Now" : "Book Now";
  const bookingHref = `/services/${service.slug}/book`;

  const phone = service.business_phone?.trim() || null;
  const tempUnavailable = Boolean(service.availability?.is_temporarily_unavailable);

  const handleCopyPhone = async () => {
    if (!phone) return;
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhone(true);
      toast({ title: "Phone number copied", description: phone, variant: "success" });
      setTimeout(() => setCopiedPhone(false), 2000);
    } catch {
      toast({ title: "Call business directly", description: phone });
    }
  };

  const handleShare = async () => {
    const shareUrl = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (navigator.share) {
        await navigator.share({ title: service.title, url: shareUrl });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      toast({ title: "Link copied to clipboard", variant: "success" });
    } catch {
      // ignore user-cancelled share
    }
  };

  return (
    <>
      {/* Desktop Right Sticky Action Card */}
      <aside className="hidden lg:block">
        <div className="sticky top-24 space-y-4 rounded-3xl border border-[#DFD8CA] bg-white p-6 shadow-sm">
          <div className="space-y-1 border-b border-[#EDE8D8] pb-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold tracking-wide text-[#5C7065] uppercase">
                Starting Price
              </span>
              {hasDiscount && (
                <Badge variant="gold" className="text-[11px]">
                  {service.discount_percent}% OFF
                </Badge>
              )}
            </div>

            {startingPaise !== null ? (
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-3xl font-bold text-[#064E3B]">
                  {formatPaiseToInr(startingPaise)}
                </span>
                {hasDiscount && originalPaise && (
                  <span className="text-sm text-[#8C968F] line-through">
                    {formatPaiseToInr(originalPaise)}
                  </span>
                )}
                <span className="text-xs font-medium text-[#5C7065]">/ {unitLabel}</span>
              </div>
            ) : (
              <p className="text-base font-semibold text-[#172B24]">Contact partner for rates</p>
            )}
          </div>

          <div className="space-y-2 text-xs text-[#46594F]">
            {service.availability_summary && (
              <p className="flex items-center gap-2 font-medium text-[#172B24]">
                <CalendarCheck className="size-4 shrink-0 text-[#126B45]" />
                <span>{service.availability_summary}</span>
              </p>
            )}
            {service.operating_hours_label && (
              <p className="flex items-center gap-2">
                <Clock className="size-4 shrink-0 text-[#5C7065]" />
                <span>Hours: {service.operating_hours_label}</span>
              </p>
            )}
          </div>

          {tempUnavailable ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              Temporarily unavailable
              {service.availability?.unavailability_reason
                ? `: ${service.availability.unavailability_reason}`
                : "."}
            </div>
          ) : (
            service.pricing.length > 0 && (
              <Button size="lg" className="w-full" asChild>
                <Link href={bookingHref}>{actionLabel}</Link>
              </Button>
            )
          )}

          {phone && (
            <div className="space-y-2 rounded-2xl border border-[#E4DEC9] bg-[#FAF7F0] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <a
                  href={normalizeTelHref(phone)}
                  className="inline-flex items-center gap-2 text-xs font-semibold text-[#064E3B] hover:underline"
                >
                  <Phone className="size-3.5 text-[#126B45]" />
                  <span>Call Now · {phone}</span>
                </a>
                <button
                  type="button"
                  onClick={handleCopyPhone}
                  aria-label="Copy business phone number"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5DE] bg-white px-2 py-1 text-[11px] font-semibold text-[#172B24] hover:bg-[#EEF5F1]"
                >
                  {copiedPhone ? <Check className="size-3 text-[#126B45]" /> : <Copy className="size-3" />}
                  {copiedPhone ? "Copied" : "Copy"}
                </button>
              </div>
              <Button variant="secondary" size="sm" className="w-full" asChild>
                <a href={normalizeTelHref(phone)}>
                  <Phone className="size-3.5" />
                  Call Business
                </a>
              </Button>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-[#EDE8D8] pt-3 text-xs text-[#5C7065]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#126B45]">
              <ShieldCheck className="size-3.5" />
              Verified Local Partner
            </span>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1 font-semibold text-[#172B24] hover:text-[#0E5B37]"
            >
              <Share2 className="size-3.5" />
              Share
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Fixed Bottom Action Bar (Replaces public bottom nav cleanly on Service Detail) */}
      <div
        aria-label="Service quick actions"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#DFD8CA] bg-white/98 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-6px_20px_rgba(6,78,59,0.08)] backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto flex max-w-xl items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#5C7065]">From</p>
            <p className="truncate text-base font-bold text-[#064E3B]">
              {startingPaise !== null ? formatPaiseToInr(startingPaise) : "On Request"}
              <span className="ml-1 text-[11px] font-normal text-[#5C7065]">/ {unitLabel}</span>
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {phone && (
              <Button variant="secondary" size="sm" asChild>
                <a href={normalizeTelHref(phone)} aria-label="Call Now">
                  <Phone className="size-4" />
                  Call Now
                </a>
              </Button>
            )}
            {!tempUnavailable && service.pricing.length > 0 && (
              <Button size="sm" asChild>
                <Link href={bookingHref}>{actionLabel}</Link>
              </Button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
