"use client";

import React, { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ArrowRight, MapPin, Search } from "lucide-react";

import { Container } from "@/components/common/Container";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BRANDING } from "@/constants/branding";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import { optimizeCloudinaryUrl } from "@/lib/cloudinary-url";
import type { PublicDistrictSummary } from "@/types/public";

export function HomeHeroSection({
  districts,
}: {
  districts: readonly PublicDistrictSummary[];
}) {
  const router = useRouter();

  const [query, setQuery] = useState("");
  const [selectedDistrict, setSelectedDistrict] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");

  const handleExploreSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (selectedDistrict) params.set("district", selectedDistrict);
    if (selectedCategory) params.set("category", selectedCategory);

    const qs = params.toString();
    router.push(qs ? `/search?${qs}` : "/explore");
  };

  return (
    <section className="relative overflow-hidden border-b border-border/80 bg-gradient-to-b from-white to-cream pt-8 pb-12 sm:pt-12 sm:pb-16">
      <Container>
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left Hero Content & Discovery Search */}
          <div className="space-y-6 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="forest">Karnataka, India</Badge>
              <Badge variant="gold">
                <MapPin className="size-3" />
                Featured: Mysuru · Hampi (Vijayanagara) · Kodagu
              </Badge>
            </div>

            <div className="space-y-3">
              <p className="text-sm font-bold tracking-wide text-forest uppercase">
                {BRANDING.tagline}
              </p>
              <h1 className="font-display text-3xl leading-[1.12] font-bold tracking-tight text-ink sm:text-5xl">
                Discover Authentic Local Karnataka
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-secondary-ink sm:text-lg">
                Explore verified local stays, heritage storytellers, traditional crafts, regional
                cuisine, and cultural festivals across Karnataka&apos;s 31 districts.
              </p>
            </div>

            {/* Hero Search & Filter Form */}
            <form
              onSubmit={handleExploreSubmit}
              className="rounded-2xl border border-border bg-white p-3.5 sm:p-4 ooru-card-elevated"
            >
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                <div className="relative sm:col-span-5">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-ink"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search Hampi, Mysuru, coffee stays..."
                    aria-label="Search Karnataka destinations or services"
                    className="h-11 w-full rounded-xl border border-input bg-cream/40 pr-3 pl-9 text-sm text-ink placeholder:text-secondary-ink/75"
                  />
                </div>

                <div className="sm:col-span-3">
                  <select
                    value={selectedDistrict}
                    onChange={(e) => setSelectedDistrict(e.target.value)}
                    aria-label="Filter by Karnataka district"
                    className="h-11 w-full rounded-xl border border-input bg-cream/40 px-3 text-sm text-ink"
                  >
                    <option value="">All Districts</option>
                    {districts.map((d) => (
                      <option key={d.id} value={d.slug}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-4">
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    aria-label="Filter by service category"
                    className="h-11 w-full rounded-xl border border-input bg-cream/40 px-3 text-sm text-ink"
                  >
                    <option value="">All 8 Categories</option>
                    {SERVICE_CATEGORIES.map((cat) => (
                      <option key={cat.slug} value={cat.slug}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <span className="text-secondary-ink">Popular:</span>
                  <button
                    type="button"
                    onClick={() => router.push("/districts/mysuru")}
                    className="cursor-pointer font-semibold text-forest hover:underline"
                  >
                    Mysuru
                  </button>
                  <span className="text-secondary-ink">·</span>
                  <button
                    type="button"
                    onClick={() => router.push("/destinations/hampi")}
                    className="cursor-pointer font-semibold text-forest hover:underline"
                  >
                    Hampi
                  </button>
                  <span className="text-secondary-ink">·</span>
                  <button
                    type="button"
                    onClick={() => router.push("/districts/kodagu")}
                    className="cursor-pointer font-semibold text-forest hover:underline"
                  >
                    Kodagu
                  </button>
                </div>

                <Button type="submit" variant="primary" size="md">
                  Explore Karnataka
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </form>
          </div>

          {/* Right Hero Visual Frame + Preserved Karnataka Map Emblem */}
          <div className="lg:col-span-5">
            <div className="relative overflow-hidden rounded-3xl border border-border bg-white p-3 ooru-card-elevated">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-deep-green">
                <Image
                  src={
                    optimizeCloudinaryUrl(BRANDING.publicImages.heroWesternGhats, 1200) ??
                    BRANDING.publicImages.heroWesternGhats
                  }
                  alt="Lush Western Ghats hills and heritage temple silhouette in Karnataka at sunrise"
                  fill
                  priority
                  fetchPriority="high"
                  sizes="(max-width: 1024px) 100vw, 45vw"
                  className="object-cover"
                />
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 px-2 pb-1">
                <div className="flex items-center gap-3">
                  <div className="relative shrink-0 overflow-hidden rounded-xl border border-border bg-white p-1">
                    <Image
                      src={BRANDING.logo.primarySrc}
                      alt={BRANDING.logo.alt}
                      width={34}
                      height={40}
                      className="h-auto w-auto object-contain"
                    />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-ink">{BRANDING.name}</p>
                    <p className="text-xs text-secondary-ink">{BRANDING.fullTitle}</p>
                  </div>
                </div>
                <Badge variant="gold">31 Districts</Badge>
              </div>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
