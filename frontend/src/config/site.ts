import { SERVICE_CATEGORIES } from "@/constants/categories";
import type {
  DashboardNavItem,
  DashboardRole,
  FooterSection,
  NavItem,
  SocialPlatformConfig,
} from "@/types/navigation";

export interface ExploreDropdownLink {
  label: string;
  href: string;
  description: string;
}

export const EXPLORE_DROPDOWN_ITEMS: readonly ExploreDropdownLink[] = [
  {
    label: "Explore Karnataka",
    href: "/explore",
    description: "Start with regional highlights, themes, and district guides.",
  },
  {
    label: "All 31 Districts",
    href: "/districts",
    description: "Browse Karnataka districts from Mysuru and Kodagu to Vijayanagara.",
  },
  {
    label: "Popular Destinations",
    href: "/destinations",
    description: "Verified places across heritage, nature, coastal, and rural Karnataka.",
  },
  {
    label: "Heritage Destinations",
    href: "/destinations?tourism_type=heritage",
    description: "UNESCO monuments, forts, palaces, and ancient temple complexes.",
  },
  {
    label: "Nature & Hills",
    href: "/destinations?tourism_type=nature",
    description: "Western Ghats hills, coffee estates, and forest waterfalls.",
  },
  {
    label: "Coastal Karnataka",
    href: "/destinations?tourism_type=coastal",
    description: "Karavali beaches, lighthouses, and seaside temple towns.",
  },
  {
    label: "Rural & Village Trails",
    href: "/destinations?tourism_type=rural",
    description: "Farm stays, craft clusters, and countryside hospitality.",
  },
  {
    label: "Interactive Tourism Map",
    href: "/map",
    description: "Explore verified destination and business locations on the map.",
  },
] as const;

export const PUBLIC_NAV_ITEMS: readonly NavItem[] = [
  {
    id: "home",
    label: "Home",
    labelKn: "Home",
    href: "/",
  },
  {
    id: "destinations",
    label: "Destinations",
    labelKn: "Destinations",
    href: "/destinations",
    hasDropdown: true,
    description: "Explore Karnataka destinations, districts, and interactive map.",
  },
  {
    id: "experiences",
    label: "Experiences",
    labelKn: "Experiences",
    href: "/categories",
    hasDropdown: true,
    description: "Eight local tourism experience categories across Karnataka.",
  },
  {
    id: "businesses",
    label: "Local Businesses",
    labelKn: "Local Businesses",
    href: "/businesses",
  },
  {
    id: "culture",
    label: "Culture & Heritage",
    labelKn: "Culture & Heritage",
    href: "/culture",
  },
  {
    id: "events",
    label: "Events",
    labelKn: "Events",
    href: "/events",
  },
] as const;

export const FOOTER_SECTIONS: readonly FooterSection[] = [
  {
    title: "Explore Karnataka",
    links: [
      { label: "Explore Karnataka", href: "/explore" },
      { label: "Districts Directory", href: "/districts" },
      { label: "Destinations", href: "/destinations" },
      { label: "Interactive Map", href: "/map" },
      { label: "Local Businesses", href: "/businesses" },
      { label: "Culture & Heritage", href: "/culture" },
      { label: "Festivals & Events", href: "/events" },
    ],
  },
  {
    title: "Experiences",
    links: SERVICE_CATEGORIES.map((category) => ({
      label: category.name,
      href: category.href,
    })),
  },
  {
    title: "Company & Support",
    links: [
      { label: "List Your Business", href: "/register/business" },
      { label: "About Us", href: "/about" },
      { label: "Contact Us", href: "/contact" },
      { label: "FAQ", href: "/faq" },
      { label: "Privacy Policy", href: "/privacy" },
      { label: "Terms & Conditions", href: "/terms" },
    ],
  },
] as const;

/**
 * Social media links remain unconfigured until official verified handles exist.
 */
export const SOCIAL_LINKS_CONFIG: readonly SocialPlatformConfig[] = [
  { id: "instagram", label: "Instagram", href: null, configured: false },
  { id: "youtube", label: "YouTube", href: null, configured: false },
  { id: "x", label: "X (Twitter)", href: null, configured: false },
  { id: "linkedin", label: "LinkedIn", href: null, configured: false },
] as const;

export const DASHBOARD_NAVIGATION: Record<
  DashboardRole,
  {
    title: string;
    subtitle: string;
    accentLabel: string;
    items: readonly DashboardNavItem[];
  }
> = {
  tourist: {
    title: "Tourist Dashboard",
    subtitle: "Manage your profile, saved Karnataka places, and travel bookings.",
    accentLabel: "Traveler Workspace",
    items: [
      { id: "overview", label: "Overview", href: "/tourist", iconName: "LayoutDashboard" },
      { id: "profile", label: "My Profile", href: "/tourist#profile", iconName: "User" },
      {
        id: "saved",
        label: "Saved Destinations",
        href: "/tourist",
        iconName: "Bookmark",
        upcoming: true,
        badge: "Soon",
      },
      {
        id: "bookings",
        label: "My Bookings",
        href: "/tourist",
        iconName: "CalendarCheck",
        upcoming: true,
        badge: "Soon",
      },
      {
        id: "notifications",
        label: "Notifications",
        href: "/tourist",
        iconName: "Bell",
        upcoming: true,
        badge: "Soon",
      },
      { id: "support", label: "Support", href: "/contact", iconName: "HelpCircle" },
    ],
  },
  business: {
    title: "Business Owner Portal",
    subtitle: "Manage your business profile, verification status, and experiences.",
    accentLabel: "Partner Workspace",
    items: [
      { id: "overview", label: "Overview", href: "/business", iconName: "LayoutDashboard" },
      { id: "profile", label: "Business Profile", href: "/business#profile", iconName: "Store" },
      {
        id: "onboarding",
        label: "Onboarding Status",
        href: "/business#onboarding",
        iconName: "ShieldCheck",
      },
      {
        id: "services",
        label: "My Services",
        href: "/business",
        iconName: "Layers",
        upcoming: true,
        badge: "Soon",
      },
      {
        id: "bookings",
        label: "Booking Requests",
        href: "/business",
        iconName: "ClipboardList",
        upcoming: true,
        badge: "Soon",
      },
      {
        id: "settings",
        label: "Account Settings",
        href: "/business",
        iconName: "Settings",
        upcoming: true,
        badge: "Soon",
      },
      { id: "support", label: "Support", href: "/contact", iconName: "HelpCircle" },
    ],
  },
  admin: {
    title: "Administrator Console",
    subtitle: "Platform governance, partner verification, and catalog management.",
    accentLabel: "Admin Governance",
    items: [
      { id: "overview", label: "Overview", href: "/admin", iconName: "LayoutDashboard" },
      {
        id: "users",
        label: "User Management",
        href: "/admin",
        iconName: "Users",
        upcoming: true,
        badge: "Soon",
      },
      {
        id: "businesses",
        label: "Business Management",
        href: "/admin",
        iconName: "Briefcase",
        upcoming: true,
        badge: "Soon",
      },
      {
        id: "verification",
        label: "Business Verification",
        href: "/admin",
        iconName: "BadgeCheck",
        upcoming: true,
        badge: "Soon",
      },
      {
        id: "destinations",
        label: "Destinations",
        href: "/destinations",
        iconName: "Map",
      },
      {
        id: "categories",
        label: "Service Categories",
        href: "/categories",
        iconName: "Layers",
      },
      {
        id: "services",
        label: "Services",
        href: "/admin",
        iconName: "Store",
        upcoming: true,
        badge: "Soon",
      },
      {
        id: "bookings",
        label: "Bookings",
        href: "/admin",
        iconName: "CalendarCheck",
        upcoming: true,
        badge: "Soon",
      },
      {
        id: "payments",
        label: "Payments",
        href: "/admin",
        iconName: "IndianRupee",
        upcoming: true,
        badge: "Soon",
      },
      {
        id: "complaints",
        label: "Complaints",
        href: "/admin",
        iconName: "MessageSquareWarning",
        upcoming: true,
        badge: "Soon",
      },
      {
        id: "reports",
        label: "Reports",
        href: "/admin",
        iconName: "Flag",
        upcoming: true,
        badge: "Soon",
      },
      {
        id: "settings",
        label: "Settings",
        href: "/admin",
        iconName: "Settings",
        upcoming: true,
        badge: "Soon",
      },
    ],
  },
};
