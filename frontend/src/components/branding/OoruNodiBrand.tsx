import Image from "next/image";
import Link from "next/link";

import { BRANDING } from "@/constants/branding";
import { cn } from "@/lib/utils";

export interface OoruNodiBrandProps {
  size?: "sm" | "md" | "lg";
  showKannada?: boolean;
  showTagline?: boolean;
  href?: string;
  inverted?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { imgWidth: 32, imgHeight: 38, titleClass: "text-sm sm:text-base", subClass: "text-[11px]" },
  md: { imgWidth: 38, imgHeight: 45, titleClass: "text-base sm:text-lg", subClass: "text-[11px] sm:text-xs" },
  lg: { imgWidth: 56, imgHeight: 66, titleClass: "text-xl sm:text-2xl", subClass: "text-xs sm:text-sm" },
} as const;

export function OoruNodiBrand({
  size = "md",
  showKannada = true,
  showTagline = false,
  href = "/",
  inverted = false,
  className,
}: OoruNodiBrandProps) {
  const dims = SIZE_MAP[size];

  const content = (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        className={cn(
          "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 shadow-xs ring-1",
          inverted ? "ring-white/25" : "ring-border"
        )}
      >
        <Image
          src={size === "lg" ? BRANDING.logo.highResSrc : BRANDING.logo.primarySrc}
          alt={BRANDING.logo.alt}
          width={dims.imgWidth}
          height={dims.imgHeight}
          className="h-auto w-auto object-contain"
          priority={size === "md"}
        />
      </span>
      <span className="flex flex-col leading-tight">
        <span className="flex items-baseline gap-1.5">
          <span
            className={cn(
              "font-bold tracking-tight",
              dims.titleClass,
              inverted ? "text-white" : "text-ink"
            )}
          >
            {BRANDING.name}
          </span>
          {showKannada && (
            <span
              lang="kn"
              className={cn(
                "font-kannada hidden font-semibold min-[380px]:inline",
                dims.subClass,
                inverted ? "text-gold" : "text-forest"
              )}
            >
              {BRANDING.kannadaName}
            </span>
          )}
        </span>
        {showTagline && (
          <span
            className={cn(
              "font-medium",
              dims.subClass,
              inverted ? "text-white/80" : "text-secondary-ink"
            )}
          >
            {BRANDING.tagline}
          </span>
        )}
      </span>
    </span>
  );

  if (!href) return content;

  return (
    <Link
      href={href}
      className="inline-flex rounded-xl transition-opacity hover:opacity-90"
      aria-label={`${BRANDING.name} — ${BRANDING.kannadaName}`}
    >
      {content}
    </Link>
  );
}
