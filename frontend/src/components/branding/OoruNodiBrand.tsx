import Image from "next/image";
import Link from "next/link";

import { BRANDING } from "@/constants/branding";
import { cn } from "@/lib/utils";

export interface OoruNodiBrandProps {
  size?: "sm" | "md" | "lg";
  showKannada?: boolean;
  showTagline?: boolean;
  subtitle?: string;
  href?: string;
  centered?: boolean;
  inverted?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: {
    imgWidth: 26,
    imgHeight: 31,
    titleClass: "text-[22px] leading-none",
    subClass: "text-[8px] tracking-[0.13em]",
    swooshClass: "w-14 h-1.5",
  },
  md: {
    imgWidth: 32,
    imgHeight: 38,
    titleClass: "text-[24px] sm:text-[28px] leading-none",
    subClass: "text-[8px] sm:text-[9px] tracking-[0.14em]",
    swooshClass: "w-16 sm:w-20 h-2",
  },
  lg: {
    imgWidth: 42,
    imgHeight: 49,
    titleClass: "text-[32px] sm:text-[36px] leading-none",
    subClass: "text-[9px] sm:text-[10px] tracking-[0.15em]",
    swooshClass: "w-20 sm:w-24 h-2",
  },
} as const;

export function OoruNodiBrand({
  size = "md",
  showTagline = true,
  subtitle = "KARNATAKA LOCAL TOURISM MARKETPLACE",
  href = "/",
  centered = false,
  inverted = false,
  className,
}: OoruNodiBrandProps) {
  const dims = SIZE_MAP[size];

  const content = (
    <span
      className={cn(
        "inline-flex shrink-0 flex-col whitespace-nowrap",
        centered ? "items-center text-center" : "items-start",
        className
      )}
    >
      <span className="inline-flex shrink-0 items-center gap-2">
        <Image
          src={size === "lg" ? BRANDING.logo.highResSrc : BRANDING.logo.primarySrc}
          alt={BRANDING.logo.alt}
          width={dims.imgWidth}
          height={dims.imgHeight}
          className="shrink-0 object-contain mix-blend-multiply"
          style={{ width: dims.imgWidth, height: dims.imgHeight }}
          loading="eager"
        />
        <span className="relative inline-flex shrink-0 flex-col items-end">
          <span
            className={cn(
              "font-brand-serif font-bold tracking-tight whitespace-nowrap",
              dims.titleClass,
              inverted ? "text-white" : "text-[#0F4C2E]"
            )}
          >
            {BRANDING.name}
          </span>
          <svg
            viewBox="0 0 92 10"
            fill="none"
            aria-hidden="true"
            className={cn("-mt-0.5 block shrink-0", dims.swooshClass)}
          >
            <path
              d="M2 6.5C26 9.5 62 7.5 90 2"
              stroke="#F2B418"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          </svg>
        </span>
      </span>

      {showTagline && (
        <span
          className={cn(
            "mt-1 font-semibold uppercase whitespace-nowrap",
            dims.subClass,
            inverted ? "text-white/90" : "text-[#2E3E36]"
          )}
        >
          {subtitle}
        </span>
      )}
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
