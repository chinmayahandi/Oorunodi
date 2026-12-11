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
  sm: { imgWidth: 30, imgHeight: 35, titleClass: "text-base", subClass: "text-[11px]" },
  md: { imgWidth: 36, imgHeight: 42, titleClass: "text-base sm:text-lg", subClass: "text-[11px] sm:text-xs" },
  lg: { imgWidth: 52, imgHeight: 61, titleClass: "text-xl sm:text-2xl", subClass: "text-xs sm:text-sm" },
} as const;

export function OoruNodiBrand({
  size = "md",
  showTagline = false,
  href = "/",
  inverted = false,
  className,
}: OoruNodiBrandProps) {
  const dims = SIZE_MAP[size];

  const content = (
    <span className={cn("inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap", className)}>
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
          className="shrink-0 object-contain"
          style={{ width: dims.imgWidth, height: dims.imgHeight }}
          priority={size === "md"}
        />
      </span>
      <span className="flex shrink-0 flex-col leading-tight whitespace-nowrap">
        <span
          className={cn(
            "font-bold tracking-tight whitespace-nowrap",
            dims.titleClass,
            inverted ? "text-white" : "text-ink"
          )}
        >
          {BRANDING.name}
        </span>
        {showTagline && (
          <span
            className={cn(
              "font-medium whitespace-nowrap",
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
      className="inline-flex shrink-0 items-center rounded-xl whitespace-nowrap transition-opacity hover:opacity-90"
      aria-label={`${BRANDING.name} — ${BRANDING.tagline}`}
    >
      {content}
    </Link>
  );
}
