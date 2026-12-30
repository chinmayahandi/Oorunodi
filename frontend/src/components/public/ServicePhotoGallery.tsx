"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Expand, ImageOff, X } from "lucide-react";

import { optimizeCloudinaryUrl } from "@/lib/cloudinary-url";
import type { PublicImageItem } from "@/types/public";

interface ServicePhotoGalleryProps {
  title: string;
  primaryImageUrl: string | null;
  images: PublicImageItem[];
}

export function ServicePhotoGallery({
  title,
  primaryImageUrl,
  images,
}: ServicePhotoGalleryProps) {
  const galleryPhotos = (() => {
    const out: Array<{ id: string; url: string; alt: string }> = [];
    const seen = new Set<string>();
    if (primaryImageUrl) {
      seen.add(primaryImageUrl);
      out.push({ id: "primary", url: primaryImageUrl, alt: title });
    }
    for (const img of images) {
      if (img.secure_url && !seen.has(img.secure_url)) {
        seen.add(img.secure_url);
        out.push({ id: img.id, url: img.secure_url, alt: img.alt_text || title });
      }
    }
    return out;
  })();

  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxIdx(null);
      if (e.key === "ArrowRight") {
        setLightboxIdx((prev) =>
          prev === null ? null : (prev + 1) % Math.max(1, galleryPhotos.length)
        );
      }
      if (e.key === "ArrowLeft") {
        setLightboxIdx((prev) =>
          prev === null
            ? null
            : (prev - 1 + Math.max(1, galleryPhotos.length)) % Math.max(1, galleryPhotos.length)
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIdx, galleryPhotos.length]);

  if (galleryPhotos.length === 0) {
    return (
      <div className="flex aspect-[16/9] w-full flex-col items-center justify-center gap-2 rounded-3xl border border-[#E4DEC9] bg-[#EFECE3] p-6 text-center text-[#5C7065]">
        <ImageOff className="size-8 text-[#0E5B37]/60" aria-hidden="true" />
        <p className="text-sm font-semibold text-[#172B24]">{title}</p>
        <p className="text-xs">No verified photographs uploaded yet</p>
      </div>
    );
  }

  const cover = galleryPhotos[0]!;
  const secondary = galleryPhotos.slice(1, 5);

  return (
    <>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
        <button
          type="button"
          onClick={() => setLightboxIdx(0)}
          aria-label={`Open fullscreen gallery for ${title}`}
          className={`group relative aspect-[16/10] w-full overflow-hidden rounded-3xl border border-[#E4DEC9] bg-[#EEF5F1] text-left ${
            secondary.length > 0 ? "sm:col-span-8" : "sm:col-span-12"
          }`}
        >
          <Image
            src={optimizeCloudinaryUrl(cover.url, 1280) ?? cover.url}
            alt={cover.alt}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 60vw"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
          <span className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-xl bg-black/70 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-xs">
            <Expand className="size-3.5" aria-hidden="true" />
            {galleryPhotos.length > 1
              ? `View All ${galleryPhotos.length} Photos`
              : "Fullscreen Photo"}
          </span>
        </button>

        {secondary.length > 0 && (
          <div className="grid grid-cols-4 gap-2 sm:col-span-4 sm:grid-cols-2">
            {secondary.map((photo, idx) => {
              const actualIndex = idx + 1;
              const isLastShown = idx === secondary.length - 1 && galleryPhotos.length > 5;
              return (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setLightboxIdx(actualIndex)}
                  aria-label={`View photo ${actualIndex + 1} of ${title}`}
                  className="group relative aspect-square overflow-hidden rounded-2xl border border-[#E4DEC9] bg-[#EEF5F1]"
                >
                  <Image
                    src={optimizeCloudinaryUrl(photo.url, 480) ?? photo.url}
                    alt={photo.alt}
                    fill
                    sizes="(max-width: 640px) 25vw, 18vw"
                    className="object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                  {isLastShown && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-xs font-bold text-white">
                      +{galleryPhotos.length - 5}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Fullscreen Lightbox */}
      {lightboxIdx !== null && galleryPhotos[lightboxIdx] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen service photograph viewer"
          className="fixed inset-0 z-50 flex flex-col justify-between bg-black/95 p-4 text-white"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-white/80">
              {lightboxIdx + 1} / {galleryPhotos.length} · {galleryPhotos[lightboxIdx]!.alt}
            </p>
            <button
              type="button"
              onClick={() => setLightboxIdx(null)}
              aria-label="Close fullscreen gallery"
              className="inline-flex size-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
            >
              <X className="size-5" />
            </button>
          </div>

          <div className="relative flex flex-1 items-center justify-center py-4">
            {galleryPhotos.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxIdx(
                    (lightboxIdx - 1 + galleryPhotos.length) % galleryPhotos.length
                  )
                }
                aria-label="Previous photograph"
                className="absolute left-2 z-10 inline-flex size-11 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
              >
                <ChevronLeft className="size-6" />
              </button>
            )}

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={
                optimizeCloudinaryUrl(galleryPhotos[lightboxIdx]!.url, 1600) ??
                galleryPhotos[lightboxIdx]!.url
              }
              alt={galleryPhotos[lightboxIdx]!.alt}
              className="max-h-[78vh] max-w-full rounded-xl object-contain"
            />

            {galleryPhotos.length > 1 && (
              <button
                type="button"
                onClick={() => setLightboxIdx((lightboxIdx + 1) % galleryPhotos.length)}
                aria-label="Next photograph"
                className="absolute right-2 z-10 inline-flex size-11 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
              >
                <ChevronRight className="size-6" />
              </button>
            )}
          </div>

          <div className="flex justify-center gap-2 overflow-x-auto pb-1">
            {galleryPhotos.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setLightboxIdx(idx)}
                className={`relative size-14 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                  idx === lightboxIdx ? "border-[#F5B700]" : "border-transparent opacity-60 hover:opacity-100"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={p.alt} className="size-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
