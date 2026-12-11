export type LocaleCode = "en" | "kn";

export type DashboardRole = "tourist" | "business" | "admin";

export interface NavItem {
  id: string;
  label: string;
  labelKn: string;
  href: string;
  hasDropdown?: boolean;
  upcoming?: boolean;
  description?: string;
}

export interface ServiceCategory {
  id: string;
  slug: string;
  name: string;
  nameKn: string;
  description: string;
  iconName:
    | "BedDouble"
    | "Compass"
    | "Theater"
    | "UtensilsCrossed"
    | "Mountain"
    | "Car"
    | "Palette"
    | "Trees";
  accentToken: "forest" | "gold" | "sunset" | "coastal" | "cultural";
  href: string;
  upcoming?: boolean;
}

export interface FooterLink {
  label: string;
  href?: string;
  upcoming?: boolean;
}

export interface FooterSection {
  title: string;
  links: FooterLink[];
}

export interface SocialPlatformConfig {
  id: "instagram" | "youtube" | "x" | "linkedin";
  label: string;
  href: string | null;
  configured: boolean;
}

export interface DashboardNavItem {
  id: string;
  label: string;
  href: string;
  iconName: string;
  upcoming?: boolean;
  badge?: string;
}

export interface BreadcrumbEntry {
  label: string;
  href?: string;
}
