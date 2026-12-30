"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
} from "lucide-react";

import { Container } from "@/components/common/Container";
import { SectionHeading } from "@/components/common/SectionHeading";
import { PublicBusinessCard } from "@/components/public/TourismCards";
import {
  KARNATAKA_DISTRICT_SHAPES,
  KARNATAKA_MAP_HEIGHT,
  KARNATAKA_MAP_VIEWBOX,
  KARNATAKA_MAP_WIDTH,
  type KarnatakaDistrictShape,
} from "@/data/karnataka-districts-map";
import type { PublicBusinessSummary, PublicDistrictSummary } from "@/types/public";

interface KarnatakaDistrictsPartnerMapProps {
  districts: PublicDistrictSummary[];
  featuredBusinesses?: PublicBusinessSummary[];
}

function getPartnerFillColor(businessCount: number, isHighlighted: boolean): string {
  if (businessCount >= 6) {
    return isHighlighted ? "#064E3B" : "#0E5B37";
  }
  if (businessCount >= 3) {
    return isHighlighted ? "#2B7A54" : "#3E9468";
  }
  if (businessCount >= 1) {
    return isHighlighted ? "#73B891" : "#9AD0B0";
  }
  return isHighlighted ? "#D8E8DD" : "#ECEAE2";
}

function getLabelTextColor(businessCount: number): string {
  return businessCount >= 3 ? "#FFFFFF" : "#1A3227";
}

export function KarnatakaDistrictsPartnerMap({
  districts,
  featuredBusinesses = [],
}: KarnatakaDistrictsPartnerMapProps) {
  const districtBySlug = useMemo(() => {
    const map = new Map<string, PublicDistrictSummary>();
    for (const d of districts) {
      map.set(d.slug, d);
    }
    return map;
  }, [districts]);

  const enrichedDistricts = useMemo(() => {
    return KARNATAKA_DISTRICT_SHAPES.map((shape) => {
      const record = districtBySlug.get(shape.slug);
      return {
        shape,
        record,
        name: record?.name ?? shape.name,
        region: record?.region ?? "Karnataka",
        businessCount: record?.business_count ?? 0,
        destinationCount: record?.destination_count ?? 0,
        overview: record?.overview ?? null,
      };
    });
  }, [districtBySlug]);

  const defaultSlug = useMemo(() => {
    const withPartners = [...enrichedDistricts]
      .filter((d) => d.businessCount > 0)
      .sort((a, b) => b.businessCount - a.businessCount)[0];
    if (withPartners) {
      return withPartners.shape.slug;
    }
    return enrichedDistricts.find((d) => d.shape.slug === "mysuru")?.shape.slug ?? "mysuru";
  }, [enrichedDistricts]);

  const [activeSlug, setActiveSlug] = useState<string>(defaultSlug);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    moved: false,
  });

  const activeItem = useMemo(
    () => enrichedDistricts.find((d) => d.shape.slug === activeSlug) ?? enrichedDistricts[0] ?? null,
    [enrichedDistricts, activeSlug]
  );

  const totalPartners = useMemo(
    () => enrichedDistricts.reduce((acc, item) => acc + item.businessCount, 0),
    [enrichedDistricts]
  );

  function clampPan(nextX: number, nextY: number, currentZoom: number) {
    if (currentZoom <= 1) {
      return { x: 0, y: 0 };
    }
    const maxOffset = ((currentZoom - 1) / currentZoom) * 180;
    return {
      x: Math.max(-maxOffset, Math.min(maxOffset, nextX)),
      y: Math.max(-maxOffset, Math.min(maxOffset, nextY)),
    };
  }

  function handleZoomChange(delta: number) {
    setZoom((prev) => {
      const next = Number(Math.max(1, Math.min(2.6, prev + delta)).toFixed(2));
      setPan((currentPan) => clampPan(currentPan.x, currentPan.y, next));
      return next;
    });
  }

  function handleResetView() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (zoom <= 1) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
      moved: false,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const st = dragStateRef.current;
    if (!st.active || zoom <= 1) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      st.moved = true;
    }
    setPan(clampPan(st.originX + dx, st.originY + dy, zoom));
  }

  function handlePointerUp() {
    dragStateRef.current.active = false;
  }

  if (!activeItem) {
    return null;
  }

  const activeShape: KarnatakaDistrictShape = activeItem.shape;

  return (
    <section
      id="local-partners"
      aria-label="Verified Local Partners Across Karnataka"
      className="scroll-mt-20"
    >
      <Container size="wide" className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <SectionHeading
            eyebrow="Local Partners"
            title="Verified Local Partners Across Karnataka"
            description="Select any of Karnataka's 31 districts to explore verified stays, guides, local culture, and experiences."
          />
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#46594F]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE5DE] bg-white px-3 py-1.5 shadow-2xs">
              <Building2 className="size-3.5 text-[#0E5B37]" aria-hidden="true" />
              <strong className="font-semibold text-[#172B24]">{totalPartners}</strong>
              Verified Partners
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE5DE] bg-white px-3 py-1.5 shadow-2xs">
              <MapPin className="size-3.5 text-[#0E5B37]" aria-hidden="true" />
              <strong className="font-semibold text-[#172B24]">31</strong>
              Districts
            </span>
          </div>
        </div>

        {/* Interactive 31-District Karnataka Map */}
        <div className="rounded-3xl border border-[#DFD8CA] bg-white p-3 shadow-xs sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#4D5E55]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-3 rounded-xs border border-[#B9C5BC] bg-[#ECEAE2]" />
                  Expanding soon
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-3 rounded-xs border border-[#65A67E] bg-[#9AD0B0]" />
                  1–2 Partners
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-3 rounded-xs border border-[#2D7751] bg-[#3E9468]" />
                  3–5 Partners
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-3 rounded-xs border border-[#064E3B] bg-[#0E5B37]" />
                  6+ Partners
                </span>
              </div>

              <div className="flex items-center gap-1 rounded-xl border border-[#E2ECE6] bg-[#F7FAF8] p-1">
                <button
                  type="button"
                  onClick={() => handleZoomChange(-0.4)}
                  disabled={zoom <= 1}
                  aria-label="Zoom out map"
                  className="flex size-8 items-center justify-center rounded-lg text-[#172B24] transition hover:bg-white disabled:opacity-40"
                >
                  <Minus className="size-3.5" />
                </button>
                <span className="min-w-[42px] text-center text-[11px] font-semibold text-[#172B24]">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => handleZoomChange(0.4)}
                  disabled={zoom >= 2.6}
                  aria-label="Zoom in map"
                  className="flex size-8 items-center justify-center rounded-lg text-[#172B24] transition hover:bg-white disabled:opacity-40"
                >
                  <Plus className="size-3.5" />
                </button>
                {zoom > 1 && (
                  <button
                    type="button"
                    onClick={handleResetView}
                    aria-label="Reset map zoom"
                    className="flex size-8 items-center justify-center rounded-lg text-[#0E5B37] transition hover:bg-white"
                  >
                    <RotateCcw className="size-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`relative overflow-hidden rounded-2xl border border-[#EAE4D7] bg-[#FAF7F0] ${
                zoom > 1 ? "cursor-grab touch-none active:cursor-grabbing" : "touch-pan-y"
              }`}
            >
              <div
                className="mx-auto w-full max-w-[540px] transition-transform duration-200 ease-out"
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                  transformOrigin: "center center",
                }}
              >
                <svg
                  viewBox={KARNATAKA_MAP_VIEWBOX}
                  width={KARNATAKA_MAP_WIDTH}
                  height={KARNATAKA_MAP_HEIGHT}
                  role="img"
                  aria-label="Interactive map of Karnataka with all 31 districts"
                  className="h-auto w-full select-none"
                >
                  {enrichedDistricts.map((item) => {
                    const isHighlighted = item.shape.slug === activeSlug;
                    const fill = getPartnerFillColor(item.businessCount, isHighlighted);
                    const textColor = getLabelTextColor(item.businessCount);
                    const isCompact = item.shape.area < 5500;
                    const fontSize = isCompact ? 7.2 : item.shape.area > 11000 ? 10 : 8.5;

                    return (
                      <Link
                        key={item.shape.slug}
                        href={`/districts/${item.shape.slug}`}
                        aria-label={`${item.name} District — ${item.businessCount} verified partner${
                          item.businessCount === 1 ? "" : "s"
                        }`}
                        onMouseEnter={() => setActiveSlug(item.shape.slug)}
                        onFocus={() => setActiveSlug(item.shape.slug)}
                        onClick={(e) => {
                          if (dragStateRef.current.moved) {
                            e.preventDefault();
                            dragStateRef.current.moved = false;
                          }
                        }}
                        className="group focus:outline-none"
                      >
                        <path
                          d={item.shape.path}
                          fill={fill}
                          fillRule="evenodd"
                          stroke={isHighlighted ? "#064E3B" : "#97A89D"}
                          strokeWidth={isHighlighted ? 1.5 : 0.85}
                          strokeLinejoin="round"
                          className="transition-colors duration-150"
                        >
                          <title>
                            {item.name} —{" "}
                            {item.businessCount > 0
                              ? `${item.businessCount} verified partner${
                                  item.businessCount === 1 ? "" : "s"
                                }`
                              : "No local partners currently available"}
                          </title>
                        </path>
                        <text
                          x={item.shape.labelX}
                          y={item.shape.labelY}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill={textColor}
                          fontSize={fontSize}
                          fontWeight={isHighlighted ? 700 : 600}
                          pointerEvents="none"
                          style={{ letterSpacing: "-0.01em" }}
                        >
                          {item.shape.shortLabel}
                        </text>
                      </Link>
                    );
                  })}

                  {/* Active District Crisp Overlay Outline */}
                  <path
                    d={activeShape.path}
                    fill="none"
                    fillRule="evenodd"
                    stroke="#F2B418"
                    strokeWidth={2.2 / zoom}
                    strokeLinejoin="round"
                    pointerEvents="none"
                  />
                </svg>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5F6F66]">
              <span>
                <strong className="font-semibold text-[#172B24]">{activeItem.name}</strong>
                {" · "}
                {activeItem.businessCount > 0
                  ? `${activeItem.businessCount} verified partner${
                      activeItem.businessCount === 1 ? "" : "s"
                    }`
                  : "No local partners currently available"}
              </span>
              <span>
                Click any district to open its travel guide, verified businesses, and bookable experiences.
              </span>
            </div>
        </div>

        {/* Verified Local Businesses Highlights (Real DB records only, zero category filter cards) */}
        {featuredBusinesses.length > 0 && (
          <div className="space-y-4 pt-2">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#172B24] sm:text-xl">
                  Featured Verified Local Businesses
                </h3>
                <p className="text-xs text-[#5F6F66] sm:text-sm">
                  Administrator-verified partners ready to host you across Karnataka.
                </p>
              </div>
              <Link
                href="/businesses"
                className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#0E5B37] hover:underline sm:text-sm"
              >
                Directory
                <ArrowRight className="size-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {featuredBusinesses.slice(0, 6).map((biz) => (
                <PublicBusinessCard key={biz.id} business={biz} />
              ))}
            </div>
          </div>
        )}
      </Container>
    </section>
  );
}
