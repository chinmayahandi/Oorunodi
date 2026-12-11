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
  Star,
  Theater,
  Trees,
  UtensilsCrossed,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useLocale } from "@/hooks/use-locale";
import {
  formatEventDateAsiaKolkata,
  formatPaiseToInr,
  pickLocalizedText,
} from "@/lib/i18n";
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
  const { locale } = useLocale();
  const title = pickLocalizedText(locale, district.name, district.name_kn);
  const overview = pickLocalizedText(locale, district.overview, district.overview_kn);

  return (
    <Card className="group flex h-full flex-col overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-forest/35 hover:shadow-md">
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-forest to-deep-green">
        {district.cover_image_url ? (
          <Image
            src={district.cover_image_url}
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
              {district.name_kn && (
                <p lang="kn" className="font-kannada text-sm text-gold">
                  {district.name_kn}
                </p>
              )}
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
          <div>
            <CardTitle className="text-lg">{title}</CardTitle>
            {locale === "en" && district.name_kn && (
              <p lang="kn" className="font-kannada text-xs font-semibold text-forest">
                {district.name_kn}
              </p>
            )}
          </div>
          {district.is_featured && <Badge variant="gold">Pilot District</Badge>}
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
  const { locale } = useLocale();
  const title = pickLocalizedText(locale, destination.name, destination.name_kn);
  const desc = pickLocalizedText(locale, destination.description, destination.description_kn);

  return (
    <Card className="group flex h-full flex-col overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-forest/35 hover:shadow-md">
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-deep-green to-coastal">
        {destination.primary_image_url ? (
          <Image
            src={destination.primary_image_url}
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
              {destination.name_kn && (
                <p lang="kn" className="font-kannada text-sm text-gold">
                  {destination.name_kn}
                </p>
              )}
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
      </div>

      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-lg">{title}</CardTitle>
            {locale === "en" && destination.name_kn && (
              <p lang="kn" className="font-kannada text-xs font-semibold text-forest">
                {destination.name_kn}
              </p>
            )}
          </div>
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
        <span className="text-xs font-medium text-secondary-ink">
          {destination.best_time_to_visit ? "Seasonal info verified" : "Karnataka"}
        </span>
        <Button variant="secondary" size="sm" asChild>
          <Link href={`/destinations/${destination.slug}`}>
            Explore Destination
            <ArrowRight className="size-3.5" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}

export function PublicCategoryCard({ category }: { category: PublicCategoryItem }) {
  const { locale } = useLocale();
  const Icon = CATEGORY_ICONS[category.icon_name] ?? Compass;

  return (
    <Card className="flex h-full flex-col justify-between transition-all duration-150 hover:border-forest/35 hover:shadow-md">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-forest/10 text-forest">
            <Icon className="size-5" aria-hidden="true" />
          </div>
          <Badge variant={category.published_service_count > 0 ? "forest" : "neutral"}>
            {category.published_service_count} service
            {category.published_service_count === 1 ? "" : "s"}
          </Badge>
        </div>

        <h3 className="mt-4 text-base font-bold text-ink">
          {pickLocalizedText(locale, category.name, category.name_kn)}
        </h3>
        {locale === "en" && (
          <p lang="kn" className="font-kannada mt-0.5 text-xs font-semibold text-forest">
            {category.name_kn}
          </p>
        )}
        <p className="mt-2 text-sm leading-relaxed text-secondary-ink">{category.description}</p>
      </CardContent>
      <CardFooter className="py-3.5">
        <Link
          href={`/categories/${category.slug}`}
          className="inline-flex w-full items-center justify-between text-xs font-semibold text-forest hover:text-deep-green"
        >
          <span>Explore {category.name}</span>
          <ArrowRight className="size-3.5" />
        </Link>
      </CardFooter>
    </Card>
  );
}

export function PublicBusinessCard({ business }: { business: PublicBusinessSummary }) {
  return (
    <Card className="flex h-full flex-col overflow-hidden transition-all duration-150 hover:border-forest/35 hover:shadow-md">
      <div className="relative aspect-[16/9] w-full bg-secondary">
        {business.cover_image_url ? (
          <Image
            src={business.cover_image_url}
            alt={business.business_name}
            fill
            sizes="(max-width: 768px) 100vw, 33vw"
            className="object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm font-semibold text-forest">
            {business.business_name}
          </div>
        )}
      </div>

      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base">{business.business_name}</CardTitle>
          <Badge variant="forest">
            <BadgeCheck className="size-3" />
            Verified
          </Badge>
        </div>
        <p className="text-xs text-secondary-ink">
          {[business.locality, business.district_name].filter(Boolean).join(", ") || "Karnataka"}
        </p>
      </CardHeader>

      <CardContent className="flex-1 space-y-2.5">
        {business.description && (
          <p className="line-clamp-2 text-sm text-secondary-ink">{business.description}</p>
        )}
        <div className="flex flex-wrap gap-1.5">
          {business.categories.map((slug) => (
            <Badge key={slug} variant="neutral" className="capitalize">
              {slug.replace("-", " ")}
            </Badge>
          ))}
        </div>
      </CardContent>

      <CardFooter>
        {business.average_rating !== null ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink">
            <Star className="size-3.5 fill-gold text-gold" />
            {business.average_rating} ({business.review_count})
          </span>
        ) : (
          <span className="text-xs text-secondary-ink">Approved Partner</span>
        )}
        <Button variant="secondary" size="sm" asChild>
          <Link href={`/businesses/${business.slug}`}>View Business</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}

export function PublicServiceCard({ service }: { service: PublicServiceSummary }) {
  return (
    <Card className="flex h-full flex-col overflow-hidden transition-all duration-150 hover:border-forest/35 hover:shadow-md">
      <div className="relative aspect-[16/10] w-full bg-muted">
        {service.primary_image_url ? (
          <Image
            src={service.primary_image_url}
            alt={service.title}
            fill
            sizes="(max-width: 768px) 100vw, 33vw"
            className="object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-secondary text-sm font-semibold text-forest">
            {service.category_name ?? service.category_slug}
          </div>
        )}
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
      </CardContent>

      <CardFooter>
        <div>
          <p className="text-sm font-bold text-ink">
            {formatPaiseToInr(service.starting_price_paise)}
          </p>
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
  const { locale } = useLocale();
  return (
    <Card id={item.slug} className="flex h-full flex-col overflow-hidden scroll-mt-24">
      {item.image_url && (
        <div className="relative aspect-[16/10] w-full bg-muted">
          <Image
            src={item.image_url}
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
        <CardTitle className="mt-1 text-lg">
          {pickLocalizedText(locale, item.title, item.title_kn)}
        </CardTitle>
        {locale === "en" && item.title_kn && (
          <p lang="kn" className="font-kannada text-xs font-semibold text-forest">
            {item.title_kn}
          </p>
        )}
      </CardHeader>
      <CardContent className="flex-1 space-y-2">
        <p className="text-sm leading-relaxed text-secondary-ink">
          {pickLocalizedText(locale, item.summary, item.summary_kn)}
        </p>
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
  const { locale } = useLocale();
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
            src={event.image_url}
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
        <CardTitle className="mt-1 text-lg">
          {pickLocalizedText(locale, event.title, event.title_kn)}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 space-y-2">
        <p className="line-clamp-3 text-sm text-secondary-ink">
          {pickLocalizedText(locale, event.description, event.description_kn)}
        </p>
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

export function PaginationLinks({
  page,
  totalPages,
  buildHref,
  className,
}: {
  page: number;
  totalPages: number;
  buildHref: (targetPage: number) => string;
  className?: string;
}) {
  if (totalPages <= 1) return null;
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1);

  return (
    <nav aria-label="Pagination" className={cn("flex flex-wrap items-center justify-between gap-3", className)}>
      <p className="text-xs font-medium text-secondary-ink">
        Page <span className="font-bold text-ink">{page}</span> of{" "}
        <span className="font-bold text-ink">{totalPages}</span>
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        {page > 1 && (
          <Button variant="secondary" size="sm" asChild>
            <Link href={buildHref(page - 1)}>Previous</Link>
          </Button>
        )}
        {pages.map((p) => (
          <Button key={p} variant={p === page ? "primary" : "ghost"} size="sm" asChild>
            <Link href={buildHref(p)} aria-current={p === page ? "page" : undefined}>
              {p}
            </Link>
          </Button>
        ))}
        {page < totalPages && (
          <Button variant="secondary" size="sm" asChild>
            <Link href={buildHref(page + 1)}>Next</Link>
          </Button>
        )}
      </div>
    </nav>
  );
}
