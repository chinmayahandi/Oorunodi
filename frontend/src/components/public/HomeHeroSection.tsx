"use client";

import React, { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ArrowRight, Compass, MapPin, Search } from "lucide-react";

import { Container } from "@/components/common/Container";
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

  const heroSrc =
    optimizeCloudinaryUrl(BRANDING.publicImages.heroWesternGhats, 1600) ??
    BRANDING.publicImages.heroWesternGhats;

  return (
    <section className="relative bg-[#F8FAF9]">
      {/* Immersive Real Karnataka Backdrop (Compact height on desktop & mobile) */}
      <div className="relative overflow-hidden bg-[#064E3B] text-white">
        <Image
          src={heroSrc}
          alt="Western Ghats hills and heritage architecture in Karnataka"
          fill
          priority
          fetchPriority="high"
          sizes="100vw"
          className="object-cover object-center opacity-55"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#064E3B]/90 via-[#064E3B]/75 to-[#172B24]/65"
          aria-hidden="true"
        />

        <Container className="relative z-10 py-6 sm:py-12 lg:py-14">
          <div className="max-w-3xl space-y-2.5 sm:space-y-4">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-[#F5B700] backdrop-blur-xs sm:px-3 sm:py-1 sm:text-xs">
              <MapPin className="size-3.5" aria-hidden="true" />
              <span>Karnataka, India · 31 Districts</span>
            </div>

            <h1 className="text-[26px] leading-[1.15] font-bold tracking-tight text-white sm:text-[44px] lg:text-[52px]">
              Discover Karnataka, Experience Local.
            </h1>

            <p className="hidden max-w-2xl text-sm leading-relaxed text-white/90 sm:block sm:text-base">
              Explore heritage landmarks, misty Western Ghats getaways, coastal trails, and verified
              local stays, guides, food, and crafts across Karnataka.
            </p>
          </div>
        </Container>
      </div>

      {/* Elevated Travel Discovery Search Card */}
      <Container className="relative z-20 -mt-4 sm:-mt-8">
        <form
          onSubmit={handleExploreSubmit}
          className="rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-[0_8px_28px_rgba(15,23,42,0.08)] sm:p-5"
        >
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-12 md:gap-3">
            <div className="relative col-span-2 md:col-span-5">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Where in Karnataka? Hampi, Mysuru, Coorg..."
                aria-label="Search Karnataka destinations or services"
                className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAF9] pr-3 pl-10 text-sm text-[#172B24] placeholder:text-[#64748B] focus:border-[#126B45] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="col-span-1 md:col-span-3">
              <select
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
                aria-label="Filter by Karnataka district"
                className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAF9] px-2.5 text-xs text-[#172B24] focus:border-[#126B45] focus:bg-white focus:outline-none sm:px-3 sm:text-sm"
              >
                <option value="">All Districts</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.slug}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-1 md:col-span-2">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="Filter by service category"
                className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAF9] px-2.5 text-xs text-[#172B24] focus:border-[#126B45] focus:bg-white focus:outline-none sm:px-3 sm:text-sm"
              >
                <option value="">All Categories</option>
                {SERVICE_CATEGORIES.map((cat) => (
                  <option key={cat.slug} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2 md:col-span-2">
              <Button type="submit" variant="primary" size="lg" className="h-11 w-full">
                <Compass className="size-4" />
                Explore
              </Button>
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap">
              <span className="shrink-0 font-medium text-[#64748B]">Popular:</span>
              {[
                { label: "Mysuru", href: "/districts/mysuru" },
                { label: "Hampi", href: "/destinations/hampi" },
                { label: "Kodagu", href: "/districts/kodagu" },
                { label: "Map", href: "/map" },
              ].map((quick) => (
                <button
                  key={quick.href}
                  type="button"
                  onClick={() => router.push(quick.href)}
                  className="shrink-0 cursor-pointer rounded-full bg-[#F8FAF9] px-2.5 py-1 font-medium whitespace-nowrap text-[#172B24] ring-1 ring-inset ring-[#E2E8F0] transition-colors hover:bg-[#126B45]/10 hover:text-[#126B45]"
                >
                  {quick.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => router.push("/explore")}
              className="hidden shrink-0 cursor-pointer items-center gap-1 font-semibold text-[#126B45] hover:underline sm:inline-flex"
            >
              Explore Karnataka
              <ArrowRight className="size-3.5" />
            </button>
          </div>
        </form>
      </Container>
    </section>
  );
}
