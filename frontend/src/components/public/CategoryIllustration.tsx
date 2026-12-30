import React from "react";

/**
 * Transparent-background full-color illustrations for the eight database-backed
 * OoruNodi Karnataka tourism service categories.
 */
export function CategoryIllustration({
  slug,
  className = "size-12 sm:size-14",
}: {
  slug: string;
  className?: string;
}) {
  switch (slug) {
    case "accommodation":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <ellipse cx="32" cy="54" rx="22" ry="4.5" fill="#7FB069" opacity="0.45" />
          <path d="M12 31L32 15L52 31H12Z" fill="#C86D3B" stroke="#7E3B18" strokeWidth="1.5" />
          <path d="M10 31.5L32 13L54 31.5" stroke="#9D4A1F" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="16" y="31" width="32" height="21" rx="2" fill="#F8E7C9" stroke="#C5A375" strokeWidth="1.4" />
          <rect x="27" y="37" width="10" height="15" rx="1.5" fill="#8C522B" />
          <rect x="19.5" y="36" width="5" height="6" rx="1" fill="#9BD0E8" stroke="#8C522B" strokeWidth="1.2" />
          <rect x="39.5" y="36" width="5" height="6" rx="1" fill="#9BD0E8" stroke="#8C522B" strokeWidth="1.2" />
          <circle cx="11" cy="39" r="5" fill="#2E7D4B" />
          <circle cx="53" cy="39" r="5" fill="#2E7D4B" />
        </svg>
      );

    case "tourist-guides":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <ellipse cx="32" cy="55" rx="18" ry="4" fill="#7FB069" opacity="0.4" />
          <path d="M19 52C19 41 24 35 32 35C40 35 45 41 45 52H19Z" fill="#2B7A4B" />
          <path d="M27 36L32 45L37 36" fill="#E8B84B" />
          <circle cx="32" cy="25" r="8.5" fill="#E2A878" />
          <path d="M22 21C22 15 27 12 32 12C37 12 42 15 42 21H22Z" fill="#C99449" />
          <path d="M19 21H45" stroke="#8E632B" strokeWidth="2.6" strokeLinecap="round" />
          <rect x="36" y="22" width="12" height="5.5" rx="2" fill="#374151" />
          <circle cx="46.5" cy="24.8" r="2.2" fill="#7DD3FC" />
        </svg>
      );

    case "cultural-activities":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <path d="M14 29C14 17 22 10 32 10C42 10 50 17 50 29" fill="#B91C1C" stroke="#F2B418" strokeWidth="2.2" />
          <path d="M19 29C19 20 25 14 32 14C39 14 45 20 45 29" fill="#F2B418" />
          <path d="M23 30C23 24 27 20 32 20C37 20 41 24 41 30V38C41 44 37 49 32 49C27 49 23 44 23 38V30Z" fill="#F4C08A" stroke="#9A3412" strokeWidth="1.4" />
          <circle cx="28" cy="34" r="1.7" fill="#172B24" />
          <circle cx="36" cy="34" r="1.7" fill="#172B24" />
          <path d="M29 41C31 43 33 43 35 41" stroke="#9A3412" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M21 51L32 47L43 51V55H21V51Z" fill="#126B45" stroke="#F2B418" strokeWidth="1.3" />
          <circle cx="32" cy="14" r="2.4" fill="#B91C1C" />
        </svg>
      );

    case "local-food":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <path d="M9 36C9 26 22 20 40 21C51 21.5 56 27 55 36C53 46 40 50 25 49C15 48 9 43 9 36Z" fill="#2E8B4E" stroke="#185C31" strokeWidth="1.5" />
          <circle cx="25" cy="38" r="6.5" fill="#FFFDF8" stroke="#E5DEC9" strokeWidth="1.2" />
          <circle cx="37" cy="40" r="6" fill="#FFFDF8" stroke="#E5DEC9" strokeWidth="1.2" />
          <circle cx="30" cy="28" r="4.5" fill="#F2B418" stroke="#C98A0E" strokeWidth="1.2" />
          <circle cx="42" cy="29" r="4.5" fill="#E05A2B" stroke="#9F3514" strokeWidth="1.2" />
          <circle cx="49" cy="36" r="3.8" fill="#5CA344" stroke="#2D6A23" strokeWidth="1.2" />
        </svg>
      );

    case "adventure-tourism":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <path d="M8 49L23 24L35 40L44 28L56 49H8Z" fill="#3B8D5C" />
          <path d="M19 49L31 28L43 49H19Z" fill="#1F6A41" />
          <circle cx="47" cy="18" r="4.5" fill="#F2B418" />
          <circle cx="29" cy="22" r="3.4" fill="#E2A878" />
          <path d="M25 27L31 26L34 36L26 36L25 27Z" fill="#EA580C" />
          <path d="M27 36L24 46M32 36L35 46" stroke="#172B24" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M36 25V47" stroke="#78350F" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case "transportation":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <ellipse cx="32" cy="51" rx="22" ry="3.5" fill="#94A3B8" opacity="0.35" />
          <path d="M12 36L17 24H43L51 35V45H12V36Z" fill="#126B45" stroke="#064E3B" strokeWidth="1.5" />
          <path d="M19 26.5H30V34H15.5L19 26.5Z" fill="#BAE6FD" />
          <path d="M32.5 26.5H41.5L47 34H32.5V26.5Z" fill="#BAE6FD" />
          <rect x="20" y="20" width="20" height="3.5" rx="1.5" fill="#F2B418" />
          <circle cx="21" cy="45" r="5.5" fill="#1F2937" />
          <circle cx="21" cy="45" r="2.3" fill="#E2E8F0" />
          <circle cx="44" cy="45" r="5.5" fill="#1F2937" />
          <circle cx="44" cy="45" r="2.3" fill="#E2E8F0" />
        </svg>
      );

    case "handicrafts":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <ellipse cx="32" cy="54" rx="16" ry="3.5" fill="#B45309" opacity="0.25" />
          <path d="M23 17H41L38 23C45 27 48 34 46 43C44 49 39 53 32 53C25 53 20 49 18 43C16 34 19 27 26 23L23 17Z" fill="#B9582B" stroke="#7C2D12" strokeWidth="1.5" />
          <ellipse cx="32" cy="17" rx="9" ry="2.6" fill="#9A3412" />
          <path d="M19 33H45" stroke="#FEF3C7" strokeWidth="2.2" />
          <path d="M20 40L24 36L28 40L32 36L36 40L40 36L44 40" stroke="#F2B418" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case "rural-tourism":
    default:
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <path d="M10 47C10 31 19 20 32 20C45 20 54 31 54 47H10Z" fill="#2E7D4B" />
          <path d="M26 23H38L41 49H23L26 23Z" fill="#60A5FA" />
          <path d="M29 25V46M32 24V47M35 25V46" stroke="#E0F2FE" strokeWidth="1.5" strokeLinecap="round" />
          <ellipse cx="32" cy="50" rx="19" ry="4.5" fill="#38BDF8" opacity="0.65" />
          <circle cx="17" cy="34" r="7" fill="#15803D" />
          <circle cx="47" cy="34" r="7" fill="#15803D" />
        </svg>
      );
  }
}
