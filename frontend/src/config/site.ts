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
    id: "explore",
    label: "Explore",
    labelKn: "Explore",
    href: "/explore",
    description: "Explore Karnataka's regions, themes, culture, and map.",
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
    id: "services",
    label: "Services",
    labelKn: "Services",
    href: "/categories",
    hasDropdown: true,
    description: "Eight local tourism service categories across Karnataka.",
  },
  {
    id: "businesses",
    label: "Local Businesses",
    labelKn: "Local Businesses",
    href: "/businesses",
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
    profileHref: string;
    notificationsHref?: string;
    items: readonly DashboardNavItem[];
  }
> = {
  tourist: {
    title: "Tourist Account",
    subtitle: "Explore Karnataka destinations, manage saved items, and update your profile.",
    accentLabel: "Traveler",
    profileHref: "/tourist/profile",
    notificationsHref: "/tourist/notifications",
    items: [
      { id: "overview", label: "Overview", href: "/tourist", iconName: "LayoutDashboard" },
      { id: "bookings", label: "My Trips", href: "/tourist/bookings", iconName: "Ticket" },
      { id: "payments", label: "Payment History", href: "/tourist/payments", iconName: "Receipt" },
      { id: "saved", label: "Saved", href: "/tourist/saved", iconName: "Bookmark" },
      { id: "itineraries", label: "My Trip Plans", href: "/tourist/itineraries", iconName: "Map" },
      { id: "trip-planner", label: "Trip Planner", href: "/trip-planner", iconName: "Compass" },
      { id: "reviews", label: "My Reviews", href: "/tourist/reviews", iconName: "Star" },
      { id: "explore", label: "Explore Destinations", href: "/tourist/explore", iconName: "Map" },
      { id: "services", label: "Explore Services", href: "/tourist/services", iconName: "Sparkles" },
      { id: "profile", label: "My Profile", href: "/tourist/profile", iconName: "User" },
      { id: "notifications", label: "Notifications", href: "/tourist/notifications", iconName: "Bell" },
      { id: "settings", label: "Account & Security", href: "/tourist/settings", iconName: "Settings" },
      { id: "support", label: "Help & Support", href: "/contact", iconName: "HelpCircle" },
    ],
  },
  business: {
    title: "Business Portal",
    subtitle: "Manage business profile, services, calendar pricing, bookings, QR verification, and earnings.",
    accentLabel: "Partner",
    profileHref: "/business/profile",
    notificationsHref: "/business/notifications",
    items: [
      { id: "overview", label: "Dashboard", href: "/business", iconName: "LayoutDashboard" },
      { id: "businesses", label: "Business Profile", href: "/business/businesses", iconName: "Store" },
      { id: "services", label: "My Services", href: "/business/services", iconName: "Package" },
      { id: "pricing", label: "Pricing & Availability", href: "/business/pricing", iconName: "CalendarClock" },
      { id: "availability", label: "Availability Schedule", href: "/business/availability", iconName: "CalendarClock" },
      { id: "verification", label: "Verification Status", href: "/business/verification", iconName: "ShieldCheck" },
      { id: "bookings", label: "Bookings & Orders", href: "/business/bookings", iconName: "Ticket" },
      { id: "qr", label: "QR Verification", href: "/business/qr", iconName: "QrCode" },
      { id: "earnings", label: "Earnings & Settlements", href: "/business/earnings", iconName: "Wallet" },
      { id: "reviews", label: "Reviews", href: "/business/reviews", iconName: "Star" },
      { id: "reports", label: "Reports", href: "/business/reports", iconName: "FileBarChart2" },
      { id: "notifications", label: "Notifications", href: "/business/notifications", iconName: "Bell" },
      { id: "profile", label: "Account Settings", href: "/business/profile", iconName: "Settings" },
      { id: "support", label: "Help & Support", href: "/contact", iconName: "HelpCircle" },
    ],
  },
  admin: {
    title: "Admin Console",
    subtitle: "Platform oversight, verification, catalog management, reports, and audit security.",
    accentLabel: "Administrator",
    profileHref: "/admin",
    notificationsHref: "/admin/verifications",
    items: [
      { id: "overview", label: "Overview", href: "/admin", iconName: "LayoutDashboard" },
      { id: "tourists", label: "Tourist Management", href: "/admin/tourists", iconName: "Users" },
      {
        id: "verifications",
        label: "Business Verification",
        href: "/admin/verifications",
        iconName: "BadgeCheck",
      },
      { id: "services", label: "Services Oversight", href: "/admin/services", iconName: "Package" },
      { id: "reviews", label: "Reviews & Maps", href: "/admin/reviews", iconName: "Star" },
      {
        id: "catalog",
        label: "Destinations & Categories",
        href: "/admin/catalog",
        iconName: "Layers",
      },
      { id: "reports", label: "Reports", href: "/admin/reports", iconName: "FileBarChart2" },
      { id: "finance", label: "Finance & Settlements", href: "/admin/finance", iconName: "Landmark" },
      { id: "audit", label: "Audit Logs & Security", href: "/admin/audit", iconName: "History" },
      { id: "support", label: "Support Center", href: "/contact", iconName: "HelpCircle" },
    ],
  },
};
