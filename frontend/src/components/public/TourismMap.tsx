"use client";

import "leaflet/dist/leaflet.css";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import L from "leaflet";
import { LocateFixed, MapPin, Star } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { formatPaiseToInr } from "@/lib/i18n";
import type { PublicMapMarker } from "@/types/public";

const DEFAULT_CENTER: [number, number] = [14.5204, 75.7224];

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return 2 * rad * Math.asin(Math.min(1, Math.sqrt(a)));
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export interface TourismMapProps {
  markers: readonly PublicMapMarker[];
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
  showControls?: boolean;
}

export default function TourismMap({
  markers,
  center = DEFAULT_CENTER,
  zoom = 7,
  heightClass = "h-[420px]",
  showControls,
}: TourismMapProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const [typeFilter, setTypeFilter] = useState<"all" | "destination" | "business" | "service">("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geoStatus, setGeoStatus] = useState<string | null>(null);

  const controlsVisible = showControls ?? markers.length > 1;

  const availableCategories = useMemo(() => {
    const cats = new Set<string>();
    markers.forEach((m) => {
      if (m.category) cats.add(m.category);
    });
    return Array.from(cats).sort();
  }, [markers]);

  const filteredMarkers = useMemo(() => {
    const list = markers.filter((m) => {
      if (typeFilter !== "all" && m.marker_type !== typeFilter) return false;
      if (categoryFilter !== "all" && m.category !== categoryFilter) return false;
      return true;
    });
    if (!userCoords) return list.map((m) => ({ ...m, distanceKm: null as number | null }));
    return list
      .map((m) => ({
        ...m,
        distanceKm: haversineKm(userCoords.lat, userCoords.lng, m.latitude, m.longitude),
      }))
      .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
  }, [markers, typeFilter, categoryFilter, userCoords]);

  function handleRequestLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoStatus("Location access is unavailable in this browser.");
      return;
    }
    setGeoStatus("Requesting your permission...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeoStatus("Sorted by straight-line distance from your location.");
      },
      () => {
        setGeoStatus("Location permission was declined. Showing verified Karnataka coordinates.");
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  useEffect(() => {
    if (!mapElRef.current) return;

    if (!mapInstanceRef.current) {
      mapInstanceRef.current = L.map(mapElRef.current, {
        center,
        zoom,
        scrollWheelZoom: false,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 18,
      }).addTo(mapInstanceRef.current);
    }

    const map = mapInstanceRef.current;
    const layerGroup = L.layerGroup().addTo(map);

    if (userCoords) {
      L.circleMarker([userCoords.lat, userCoords.lng], {
        radius: 7,
        fillColor: "#2563EB",
        color: "#FFFFFF",
        weight: 2.5,
        fillOpacity: 0.95,
      })
        .bindPopup('<p style="margin:0;font-size:12px;font-weight:700;">Your Location</p>')
        .addTo(layerGroup);
    }

    filteredMarkers.forEach((marker) => {
      const color =
        marker.marker_type === "destination"
          ? "#126B45"
          : marker.marker_type === "service"
            ? "#0369A1"
            : "#F97316";
      const circle = L.circleMarker([marker.latitude, marker.longitude], {
        radius: 8,
        fillColor: color,
        color: "#FFFFFF",
        weight: 2,
        opacity: 1,
        fillOpacity: 0.92,
      });

      const safeTitle = escapeHtml(marker.title);
      const safeDistrict = escapeHtml(marker.district_name ?? "Karnataka");
      const safeType =
        marker.marker_type === "destination"
          ? "Destination"
          : marker.marker_type === "service"
            ? "Verified Service"
            : "Verified Business";
      const priceLine =
        marker.starting_price_paise != null
          ? `<p style="margin:2px 0;font-size:12px;font-weight:600;color:#126B45;">From ${escapeHtml(formatPaiseToInr(marker.starting_price_paise))}</p>`
          : "";
      const ratingLine =
        marker.marker_type !== "destination"
          ? `<p style="margin:2px 0 6px;font-size:11px;color:#475569;">${
              (marker.review_count ?? 0) > 0 && marker.average_rating != null
                ? `★ ${marker.average_rating.toFixed(1)} (${marker.review_count})`
                : "No reviews yet"
            }</p>`
          : "";

      circle.bindPopup(
        `<div style="font-family: sans-serif; min-width: 175px;">
          <p style="margin:0 0 4px; font-size:11px; font-weight:700; color:${color}; text-transform:uppercase;">${safeType}</p>
          <p style="margin:0 0 2px; font-size:14px; font-weight:700; color:#172B24;">${safeTitle}</p>
          <p style="margin:0 0 4px; font-size:12px; color:#64748B;">${safeDistrict}</p>
          ${priceLine}${ratingLine}
          <a href="${marker.href}" style="font-size:12px; font-weight:700; color:#126B45; text-decoration:underline;">View Details →</a>
        </div>`
      );
      circle.addTo(layerGroup);
    });

    if (filteredMarkers.length === 1 && filteredMarkers[0]) {
      map.setView([filteredMarkers[0].latitude, filteredMarkers[0].longitude], 12);
    } else if (filteredMarkers.length > 1) {
      const bounds = L.latLngBounds(
        filteredMarkers.map((m) => [m.latitude, m.longitude] as [number, number])
      );
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 11 });
    } else {
      map.setView(center, zoom);
    }

    return () => {
      layerGroup.remove();
    };
  }, [filteredMarkers, userCoords, center, zoom]);

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  return (
    <div className="space-y-4">
      {controlsVisible && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-white p-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: "All" },
                { id: "destination", label: "Destinations" },
                { id: "service", label: "Services" },
                { id: "business", label: "Businesses" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  typeFilter === opt.id
                    ? "bg-[#126B45] text-white"
                    : "border border-slate-200 bg-[#F8FAF9] text-slate-700 hover:bg-slate-100"
                }`}
              >
                {opt.label}
              </button>
            ))}

            {availableCategories.length > 1 && (
              <select
                aria-label="Filter map by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="ml-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 focus:border-[#126B45] focus:outline-none"
              >
                <option value="all">All Categories</option>
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            type="button"
            onClick={handleRequestLocation}
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-[#064E3B] transition hover:bg-emerald-100"
          >
            <LocateFixed className="size-3.5" />
            {userCoords ? "Refresh Location" : "Use My Location"}
          </button>
        </div>
      )}

      {geoStatus && <p className="text-xs text-slate-500">{geoStatus}</p>}

      <div
        ref={mapElRef}
        className={`w-full overflow-hidden rounded-2xl border border-border bg-muted ${heightClass}`}
        aria-label="Interactive Karnataka Tourism Map"
      />

      {/* Accessible keyboard-navigable list alternative */}
      {filteredMarkers.length > 0 && (
        <div className="rounded-2xl border border-border bg-white p-4">
          <p className="mb-3 text-xs font-bold tracking-wide text-secondary-ink uppercase">
            Mapped Locations ({filteredMarkers.length})
          </p>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {filteredMarkers.map((marker) => (
              <li key={`${marker.marker_type}-${marker.id}`}>
                <Link
                  href={marker.href}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border/70 px-3 py-2 text-xs transition-colors hover:bg-secondary/70"
                >
                  <div className="min-w-0">
                    <span className="inline-flex min-w-0 items-center gap-2 font-semibold text-ink">
                      <MapPin
                        className={`size-3.5 shrink-0 ${
                          marker.marker_type === "destination"
                            ? "text-forest"
                            : marker.marker_type === "service"
                              ? "text-sky-700"
                              : "text-sunset"
                        }`}
                      />
                      <span className="truncate">{marker.title}</span>
                    </span>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 pl-5 text-[11px] text-slate-500">
                      {marker.starting_price_paise != null && (
                        <span className="font-semibold text-[#126B45]">
                          {formatPaiseToInr(marker.starting_price_paise)}
                        </span>
                      )}
                      {marker.marker_type !== "destination" && (
                        <span>
                          {(marker.review_count ?? 0) > 0 && marker.average_rating != null ? (
                            <span className="inline-flex items-center gap-0.5">
                              <Star className="size-2.5 fill-amber-400 text-amber-400" />
                              {marker.average_rating.toFixed(1)} ({marker.review_count})
                            </span>
                          ) : (
                            "No reviews yet"
                          )}
                        </span>
                      )}
                      {marker.distanceKm !== null && (
                        <span>{marker.distanceKm.toFixed(1)} km away</span>
                      )}
                    </div>
                  </div>
                  <Badge
                    variant={
                      marker.marker_type === "destination"
                        ? "forest"
                        : marker.marker_type === "service"
                          ? "coastal"
                          : "sunset"
                    }
                  >
                    {marker.marker_type === "destination"
                      ? "Place"
                      : marker.marker_type === "service"
                        ? "Service"
                        : "Business"}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
