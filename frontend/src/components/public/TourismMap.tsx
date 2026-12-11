"use client";

import "leaflet/dist/leaflet.css";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import L from "leaflet";
import { MapPin } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { PublicMapMarker } from "@/types/public";

export interface TourismMapProps {
  markers: readonly PublicMapMarker[];
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
}

export default function TourismMap({
  markers,
  center = [14.5204, 75.7224], // Central Karnataka
  zoom = 7,
  heightClass = "h-[420px]",
}: TourismMapProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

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

    markers.forEach((marker) => {
      const color = marker.marker_type === "destination" ? "#126B45" : "#F97316";
      const circle = L.circleMarker([marker.latitude, marker.longitude], {
        radius: 8,
        fillColor: color,
        color: "#FFFFFF",
        weight: 2,
        opacity: 1,
        fillOpacity: 0.92,
      });

      const safeTitle = marker.title.replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const safeDistrict = (marker.district_name ?? "Karnataka")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      const safeType = marker.marker_type === "destination" ? "Destination" : "Verified Business";

      circle.bindPopup(
        `<div style="font-family: sans-serif; min-width: 160px;">
          <p style="margin:0 0 4px; font-size:11px; font-weight:700; color:${color}; text-transform:uppercase;">${safeType}</p>
          <p style="margin:0 0 2px; font-size:14px; font-weight:700; color:#172B24;">${safeTitle}</p>
          <p style="margin:0 0 8px; font-size:12px; color:#64748B;">${safeDistrict}</p>
          <a href="${marker.href}" style="font-size:12px; font-weight:700; color:#126B45; text-decoration:underline;">View Details →</a>
        </div>`
      );
      circle.addTo(layerGroup);
    });

    if (markers.length === 1 && markers[0]) {
      map.setView([markers[0].latitude, markers[0].longitude], 12);
    } else if (markers.length > 1) {
      const bounds = L.latLngBounds(markers.map((m) => [m.latitude, m.longitude] as [number, number]));
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 11 });
    } else {
      map.setView(center, zoom);
    }

    return () => {
      layerGroup.remove();
    };
  }, [markers, center, zoom]);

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
      <div
        ref={mapElRef}
        className={`w-full overflow-hidden rounded-2xl border border-border bg-muted ${heightClass}`}
        aria-label="Interactive Karnataka Tourism Map"
      />

      {/* Accessible keyboard-navigable list alternative */}
      {markers.length > 0 && (
        <div className="rounded-2xl border border-border bg-white p-4">
          <p className="mb-3 text-xs font-bold tracking-wide text-secondary-ink uppercase">
            Mapped Locations ({markers.length})
          </p>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {markers.map((marker) => (
              <li key={`${marker.marker_type}-${marker.id}`}>
                <Link
                  href={marker.href}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border/70 px-3 py-2 text-xs transition-colors hover:bg-secondary/70"
                >
                  <span className="inline-flex min-w-0 items-center gap-2 font-semibold text-ink">
                    <MapPin
                      className={`size-3.5 shrink-0 ${
                        marker.marker_type === "destination" ? "text-forest" : "text-sunset"
                      }`}
                    />
                    <span className="truncate">{marker.title}</span>
                  </span>
                  <Badge variant={marker.marker_type === "destination" ? "forest" : "sunset"}>
                    {marker.marker_type === "destination" ? "Place" : "Business"}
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
