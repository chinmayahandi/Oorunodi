"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BedDouble,
  Calendar,
  Car,
  Compass,
  MapPin,
  Mountain,
  Palette,
  Theater,
  Trees,
  UtensilsCrossed,
} from "lucide-react";

import { SaveToggleButton } from "@/components/public/SaveToggleButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { optimizeCloudinaryUrl } from "@/lib/cloudinary-url";
import { formatEventDateAsiaKolkata, formatPaiseToInr } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type {
  PublicBusinessSummary,
  PublicCategoryItem,
  PublicCultureItem,
  PublicDestinationSummary,
  PublicDistrictSummary,
  PublicEventItem,
  PublicServiceSummary,
} from "@/types/public";

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  BedDouble,
  Compass,
  Theater,
  UtensilsCrossed,
  Mountain,
  Car,
  Palette,
  Trees,
};

export function PublicDistrictCard({ district }: { district: PublicDistrictSummary }) {
  const title = district.name;
  const overview = district.overview;

  return (
    <Card className="group flex h-full flex-col overflow-hidden border-[#E2E8F0] bg-white transition-all duration-150 hover:-translate-y-0.5 hover:border-[#126B45]/35 hover:shadow-md">
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#064E3B]">
        {district.cover_image_url ? (
          <Image
            src={optimizeCloudinaryUrl(district.cover_image_url, 640) ?? district.cover_image_url}
            alt={`${district.name} district, Karnataka`}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full flex-col justify-between p-4 text-white">
            <Badge variant="gold" className="w-fit">
              {district.region ?? "Karnataka"}
            </Badge>
            <div>
              <p className="font-display text-xl font-bold">{district.name}</p>
            </div>
          </div>
        )}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          {district.region && (
            <span className="rounded-full bg-ink/75 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-xs">
              {district.region}
            </span>
          )}
        </div>
      </div>

      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-lg">{title}</CardTitle>
          {district.is_featured && <Badge variant="gold">Featured District</Badge>}
        </div>
      </CardHeader>

      <CardContent className="flex-1 space-y-3">
        <p className="line-clamp-3 text-sm leading-relaxed text-secondary-ink">
          {overview || "Verified Karnataka district directory entry."}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {district.tourism_types.slice(0, 3).map((t) => (
            <span
              key={t}
              className="rounded-lg bg-muted px-2 py-0.5 text-[11px] font-medium text-ink capitalize"
            >
              {t}
            </span>
          ))}
        </div>
      </CardContent>

      <CardFooter className="text-xs text-secondary-ink">
        <span>
          {district.destination_count} destination{district.destination_count === 1 ? "" : "s"} ·{" "}
          {district.business_count} business{district.business_count === 1 ? "" : "es"}
        </span>
        <Button variant="secondary" size="sm" asChild>
          <Link href={`/districts/${district.slug}`}>
            Explore
            <ArrowRight className="size-3.5" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}

export function PublicDestinationCard({
  destination,
}: {
  destination: PublicDestinationSummary;
}) {
  const title = destination.name;
  const desc = destination.description;

  return (
    <Card className="group flex h-full flex-col overflow-hidden border-[#E2E8F0] bg-white transition-all duration-150 hover:-translate-y-0.5 hover:border-[#126B45]/35 hover:shadow-md">
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#064E3B]">
        {destination.primary_image_url ? (
          <Image
            src={
              optimizeCloudinaryUrl(destination.primary_image_url, 640) ??
              destination.primary_image_url
            }
            alt={destination.primary_image_alt || `${destination.name}, Karnataka`}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full flex-col justify-between p-4 text-white">
            <span className="inline-flex w-fit items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold">
              <MapPin className="size-3" />
              {destination.district_name ?? "Karnataka"}
            </span>
            <div>
              <p className="font-display text-xl font-bold">{destination.name}</p>
            </div>
          </div>
        )}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          {destination.district_name && (
            <span className="inline-flex items-center gap-1 rounded-full bg-ink/75 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-xs">
              <MapPin className="size-3" />
              {destination.district_name}
            </span>
          )}
        </div>
        <div className="absolute top-3 right-3">
          <SaveToggleButton
            itemType="destination"
            itemId={destination.id}
            itemTitle={destination.name}
          />
        </div>
      </div>

      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-lg">{title}</CardTitle>
          {destination.tourism_types[0] && (
            <Badge variant="forest" className="capitalize">
              {destination.tourism_types[0]}
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="flex-1 space-y-2.5">
        <p className="line-clamp-3 text-sm leading-relaxed text-secondary-ink">{desc}</p>
        {destination.locality && (
          <p className="text-xs font-medium text-secondary-ink">{destination.locality}</p>
        )}
      </CardContent>

      <CardFooter>
        <span className="truncate text-xs font-medium text-[#64748B]">
          {destination.best_time_to_visit || destination.district_name || "Karnataka"}
        </span>
        <Button variant="secondary" size="sm" asChild>
          <Link href={`/destinations/${destination.slug}`}>
            Explore
            <ArrowRight className="size-3.5" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}

export function PublicCategoryCard({ category }: { category: PublicCategoryItem }) {
  const Icon = CATEGORY_ICONS[category.icon_name] ?? Compass;

  return (
    <Link
      href={`/categories/${category.slug}`}
      className="group flex h-full flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-[#126B45]/40 hover:shadow-md sm:p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#126B45]/10 text-[#126B45] transition-all duration-200 group-hover:scale-105 group-hover:bg-[#126B45] group-hover:text-white sm:size-10">
          <Icon className="size-4.5 transition-transform duration-200 group-hover:scale-110 sm:size-5" aria-hidden="true" />
        </div>
        {category.published_service_count > 0 && (
          <Badge variant="forest" className="text-[11px]">
            {category.published_service_count}
          </Badge>
        )}
      </div>

      <div className="mt-2.5 space-y-1 sm:mt-3">
        <h3 className="text-xs font-semibold text-[#172B24] group-hover:text-[#064E3B] sm:text-base">
          {category.name}
        </h3>
        <p className="hidden line-clamp-2 text-xs leading-relaxed text-[#64748B] sm:block">
          {category.description}
        </p>
      </div>
    </Link>
  );
}

export function PublicBusinessCard({ business }: { business: PublicBusinessSummary }) {
  return (
    <Card className="group flex h-full flex-col overflow-hidden border-[#E2E8F0] bg-white transition-all duration-150 hover:-translate-y-0.5 hover:border-[#126B45]/35 hover:shadow-md">
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
        {business.cover_image_url || business.profile_image_url ? (
          <Image
            src={
              optimizeCloudinaryUrl(
                business.cover_image_url ?? business.profile_image_url ?? "",
                640
              ) ??
              business.cover_image_url ??
              business.profile_image_url ??
              ""
            }
            alt={business.business_name}
            fill
            sizes="(max-width: 768px) 100vw, 33vw"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-[#EEF5F1] p-4 text-center text-sm font-semibold text-[#126B45]">
            {business.business_name}
          </div>
        )}
      </div>

      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base font-semibold text-[#172B24]">
            {business.business_name}
          </CardTitle>
          <Badge variant="forest" className="shrink-0">
            <BadgeCheck className="size-3" />
            Verified
          </Badge>
        </div>
        <p className="inline-flex items-center gap-1 text-xs text-[#64748B]">
          <MapPin className="size-3 text-[#126B45]" />
          {[business.locality, business.district_name].filter(Boolean).join(", ") || "Karnataka"}
        </p>
      </CardHeader>

      <CardContent className="flex-1 space-y-2.5">
        {business.description && (
          <p className="line-clamp-2 text-sm text-[#64748B]">{business.description}</p>
        )}
        <div className="flex flex-wrap gap-1.5">
          {business.categories.map((slug) => (
            <Badge key={slug} variant="neutral" className="capitalize">
              {slug.replace(/-/g, " ")}
            </Badge>
          ))}
        </div>
      </CardContent>

      <CardFooter className="border-slate-100">
        <span className="text-xs font-medium text-[#64748B]">Verified Partner</span>
        <Button variant="secondary" size="sm" asChild>
          <Link href={`/businesses/${business.slug}`}>View Details</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}

export function PublicServiceCard({ service }: { service: PublicServiceSummary }) {
  return (
    <Card className="group flex h-full flex-col overflow-hidden transition-all duration-150 hover:-translate-y-0.5 hover:border-forest/35 hover:shadow-md">
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-muted">
        {service.primary_image_url ? (
          <Image
            src={optimizeCloudinaryUrl(service.primary_image_url, 640) ?? service.primary_image_url}
            alt={service.title}
            fill
            sizes="(max-width: 768px) 100vw, 33vw"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-secondary text-sm font-semibold text-forest">
            {service.category_name ?? service.category_slug}
          </div>
        )}
        <div className="absolute top-3 right-3">
          <SaveToggleButton
            itemType="service"
            itemId={service.id}
            itemTitle={service.title}
          />
        </div>
      </div>

      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base">{service.title}</CardTitle>
          {service.business_verified && (
            <Badge variant="forest">
              <BadgeCheck className="size-3" />
              Verified
            </Badge>
          )}
        </div>
        <p className="text-xs text-secondary-ink">
          {service.business_name} · {service.district_name ?? "Karnataka"}
        </p>
      </CardHeader>

      <CardContent className="flex-1 space-y-2">
        {service.summary && (
          <p className="line-clamp-2 text-sm text-secondary-ink">{service.summary}</p>
        )}
        {service.availability_summary && (
          <p className="text-xs font-medium text-[#64748B]">{service.availability_summary}</p>
        )}
      </CardContent>

      <CardFooter>
        <div>
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-bold text-[#126B45]">
              {formatPaiseToInr(service.discounted_price_paise ?? service.starting_price_paise)}
            </p>
            {Boolean(service.discount_percent && service.discount_percent > 0) && (
              <>
                <span className="text-xs text-slate-400 line-through">
                  {formatPaiseToInr(service.starting_price_paise)}
                </span>
                <Badge variant="gold" className="text-[10px]">
                  {service.discount_percent}% OFF
                </Badge>
              </>
            )}
          </div>
          {service.pricing_unit && (
            <p className="text-[11px] text-secondary-ink">
              {service.pricing_unit.replace("_", " ")}
            </p>
          )}
        </div>
        <Button variant="secondary" size="sm" asChild>
          <Link href={`/services/${service.slug}`}>View Details</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}

export function PublicCultureCard({ item }: { item: PublicCultureItem }) {
  return (
    <Card id={item.slug} className="flex h-full flex-col overflow-hidden scroll-mt-24">
      {item.image_url && (
        <div className="relative aspect-[16/10] w-full bg-muted">
          <Image
            src={optimizeCloudinaryUrl(item.image_url, 640) ?? item.image_url}
            alt={item.title}
            fill
            sizes="(max-width: 768px) 100vw, 33vw"
            className="object-cover"
          />
        </div>
      )}
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="cultural" className="capitalize">
            {item.category.replace("_", " ")}
          </Badge>
          <Badge variant="neutral">{item.region}</Badge>
        </div>
        <CardTitle className="mt-1 text-lg">{item.title}</CardTitle>
      </CardHeader>
      <CardContent className="flex-1 space-y-2">
        <p className="text-sm leading-relaxed text-secondary-ink">{item.summary}</p>
      </CardContent>
      <CardFooter className="text-xs text-secondary-ink">
        <span>{item.district_name ? `Related: ${item.district_name}` : item.region}</span>
        {item.district_slug && (
          <Link
            href={`/districts/${item.district_slug}`}
            className="font-semibold text-forest hover:underline"
          >
            Explore District
          </Link>
        )}
      </CardFooter>
    </Card>
  );
}

export function PublicEventCard({ event }: { event: PublicEventItem }) {
  const dateLabel = formatEventDateAsiaKolkata(
    event.start_date,
    event.dates_confirmed,
    event.date_note
  );

  return (
    <Card className="flex h-full flex-col overflow-hidden">
      {event.image_url && (
        <div className="relative aspect-[16/10] w-full bg-muted">
          <Image
            src={optimizeCloudinaryUrl(event.image_url, 640) ?? event.image_url}
            alt={event.title}
            fill
            sizes="(max-width: 768px) 100vw, 33vw"
            className="object-cover"
          />
        </div>
      )}
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="sunset" className="capitalize">
            {event.event_type.replace("_", " ")}
          </Badge>
          <Badge variant={event.dates_confirmed ? "forest" : "gold"}>
            {event.dates_confirmed ? "Confirmed Date" : "Dates TBA"}
          </Badge>
        </div>
        <CardTitle className="mt-1 text-lg">{event.title}</CardTitle>
      </CardHeader>
      <CardContent className="flex-1 space-y-2">
        <p className="line-clamp-3 text-sm text-secondary-ink">{event.description}</p>
        <p className="inline-flex items-start gap-1.5 text-xs font-medium text-ink">
          <Calendar className="mt-0.5 size-3.5 shrink-0 text-forest" />
          <span>{dateLabel}</span>
        </p>
        <p className="inline-flex items-start gap-1.5 text-xs text-secondary-ink">
          <MapPin className="mt-0.5 size-3.5 shrink-0 text-sunset" />
          <span>
            {event.venue}
            {event.district_name ? `, ${event.district_name}` : ""}
          </span>
        </p>
      </CardContent>
      <CardFooter>
        <span className="text-xs text-secondary-ink">Asia/Kolkata</span>
        <Button variant="secondary" size="sm" asChild>
          <Link href={`/events/${event.slug}`}>View Details</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}

export interface PaginationLinksProps {
  page: number;
  totalPages: number;
  basePath: string;
  queryParams?: Record<string, string | number | boolean | undefined | null>;
  pageParam?: string;
  className?: string;
}

export function PaginationLinks({
  page,
  totalPages,
  basePath,
  queryParams,
  pageParam = "page",
  className,
}: PaginationLinksProps) {
  if (!Number.isFinite(totalPages) || totalPages <= 1) return null;
  const safeTotal = Math.max(1, Math.trunc(totalPages));
  const currentPage = Math.min(Math.max(1, Math.trunc(page) || 1), safeTotal);
  const pages = Array.from({ length: safeTotal }, (_, i) => i + 1);

  const buildPageUrl = (targetPage: number): string => {
    const params = new URLSearchParams();
    if (queryParams) {
      for (const [key, val] of Object.entries(queryParams)) {
        if (val !== undefined && val !== null && String(val).trim() !== "") {
          params.set(key, String(val));
        }
      }
    }
    params.set(pageParam, String(targetPage));
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  return (
    <nav aria-label="Pagination" className={cn("flex flex-wrap items-center justify-between gap-3", className)}>
      <p className="text-xs font-medium text-secondary-ink">
        Page <span className="font-bold text-ink">{currentPage}</span> of{" "}
        <span className="font-bold text-ink">{safeTotal}</span>
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        {currentPage > 1 && (
          <Button variant="secondary" size="sm" asChild>
            <Link href={buildPageUrl(currentPage - 1)}>Previous</Link>
          </Button>
        )}
        {pages.map((p) => (
          <Button key={p} variant={p === currentPage ? "primary" : "ghost"} size="sm" asChild>
            <Link href={buildPageUrl(p)} aria-current={p === currentPage ? "page" : undefined}>
              {p}
            </Link>
          </Button>
        ))}
        {currentPage < safeTotal && (
          <Button variant="secondary" size="sm" asChild>
            <Link href={buildPageUrl(currentPage + 1)}>Next</Link>
          </Button>
        )}
      </div>
    </nav>
  );
}
