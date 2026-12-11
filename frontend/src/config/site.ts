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
  labelKn: string;
  href: string;
  description: string;
}

export const EXPLORE_DROPDOWN_ITEMS: readonly ExploreDropdownLink[] = [
  {
    label: "Explore by District",
    labelKn: "ಜಿಲ್ಲೆಗಳ ಮೂಲಕ ಅನ್ವೇಷಿಸಿ",
    href: "/districts",
    description: "Browse Karnataka districts from Mysuru & Kodagu to Vijayanagara.",
  },
  {
    label: "Popular Destinations",
    labelKn: "ಜನಪ್ರಿಯ ತಾಣಗಳು",
    href: "/destinations",
    description: "All published tourist destinations across Karnataka.",
  },
  {
    label: "Heritage Destinations",
    labelKn: "ಪರಂಪರೆ ತಾಣಗಳು",
    href: "/destinations?tourism_type=heritage",
    description: "UNESCO monuments, forts, palaces, and ancient temple complexes.",
  },
  {
    label: "Nature Destinations",
    labelKn: "ಪ್ರಕೃತಿ ತಾಣಗಳು",
    href: "/destinations?tourism_type=nature",
    description: "Western Ghats hills, coffee estates, and forest waterfalls.",
  },
  {
    label: "Coastal Destinations",
    labelKn: "ಕರಾವಳಿ ತಾಣಗಳು",
    href: "/destinations?tourism_type=coastal",
    description: "Karavali beaches, lighthouses, and temple towns.",
  },
  {
    label: "Rural Destinations",
    labelKn: "ಗ್ರಾಮೀಣ ತಾಣಗಳು",
    href: "/destinations?tourism_type=rural",
    description: "Village crafts, estates, and authentic countryside experiences.",
  },
  {
    label: "Religious Destinations",
    labelKn: "ಧಾರ್ಮಿಕ ತಾಣಗಳು",
    href: "/destinations?tourism_type=religious",
    description: "Historic pilgrimage centers and sacred architecture.",
  },
  {
    label: "Interactive Tourism Map",
    labelKn: "ಪ್ರವಾಸಿ ನಕ್ಷೆ",
    href: "/map",
    description: "Explore verified destination and business coordinates on the map.",
  },
] as const;

export const PUBLIC_NAV_ITEMS: readonly NavItem[] = [
  {
    id: "home",
    label: "Home",
    labelKn: "ಮುಖಪುಟ",
    href: "/",
  },
  {
    id: "explore",
    label: "Explore Karnataka",
    labelKn: "ಕರ್ನಾಟಕ ಅನ್ವೇಷಿಸಿ",
    href: "/explore",
    hasDropdown: true,
    description: "Explore Karnataka districts, destinations, and interactive map.",
  },
  {
    id: "services",
    label: "Services",
    labelKn: "ಸೇವೆಗಳು",
    href: "/categories",
    hasDropdown: true,
    description: "Eight curated tourism service categories across Karnataka.",
  },
  {
    id: "businesses",
    label: "Local Businesses",
    labelKn: "ಸ್ಥಳೀಯ ಉದ್ಯಮಗಳು",
    href: "/businesses",
  },
  {
    id: "culture",
    label: "Culture and Heritage",
    labelKn: "ಸಂಸ್ಕೃತಿ ಮತ್ತು ಪರಂಪರೆ",
    href: "/culture",
  },
  {
    id: "events",
    label: "Events",
    labelKn: "ಉತ್ಸವಗಳು",
    href: "/events",
  },
] as const;

export const FOOTER_SECTIONS: readonly FooterSection[] = [
  {
    title: "Explore Karnataka",
    links: [
      { label: "Home", href: "/" },
      { label: "Explore Hub", href: "/explore" },
      { label: "All Districts", href: "/districts" },
      { label: "All Destinations", href: "/destinations" },
      { label: "Interactive Map", href: "/map" },
      { label: "Local Businesses", href: "/businesses" },
      { label: "Culture & Heritage", href: "/culture" },
      { label: "Festivals & Events", href: "/events" },
    ],
  },
  {
    title: "Service Categories",
    links: SERVICE_CATEGORIES.map((category) => ({
      label: category.name,
      href: category.href,
    })),
  },
  {
    title: "Platform & Policies",
    links: [
      { label: "Register Your Business", href: "/register/business" },
      { label: "About Us", href: "/about" },
      { label: "Contact Us", href: "/contact" },
      { label: "FAQ", href: "/faq" },
      { label: "Privacy Policy", href: "/privacy" },
      { label: "Terms & Conditions", href: "/terms" },
      { label: "Trip Planner (Phase 8)", upcoming: true },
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
    title: "Tourist Portal",
    subtitle: "Plan trips, discover verified Karnataka experiences, and manage bookings.",
    accentLabel: "Explorer Workspace",
    items: [
      { id: "overview", label: "Overview", href: "/tourist", iconName: "LayoutDashboard" },
      {
        id: "saved",
        label: "Saved Destinations",
        href: "/tourist",
        iconName: "Bookmark",
        upcoming: true,
        badge: "Phase 6",
      },
      {
        id: "bookings",
        label: "My Bookings",
        href: "/tourist",
        iconName: "CalendarCheck",
        upcoming: true,
        badge: "Phase 7",
      },
      {
        id: "itineraries",
        label: "Trip Planner",
        href: "/tourist",
        iconName: "Map",
        upcoming: true,
        badge: "Phase 8",
      },
      {
        id: "profile",
        label: "Profile & Preferences",
        href: "/tourist",
        iconName: "User",
        upcoming: true,
        badge: "Phase 6",
      },
    ],
  },
  business: {
    title: "Business Owner Portal",
    subtitle: "Manage local tourism listings, availability, and customer inquiries.",
    accentLabel: "Partner Workspace",
    items: [
      { id: "overview", label: "Overview", href: "/business", iconName: "LayoutDashboard" },
      {
        id: "listings",
        label: "My Listings",
        href: "/business",
        iconName: "Store",
        upcoming: true,
        badge: "Phase 5",
      },
      {
        id: "verification",
        label: "KYC Verification",
        href: "/business",
        iconName: "ShieldCheck",
        upcoming: true,
        badge: "Phase 4",
      },
      {
        id: "bookings",
        label: "Reservations",
        href: "/business",
        iconName: "ClipboardList",
        upcoming: true,
        badge: "Phase 7",
      },
      {
        id: "payouts",
        label: "Earnings & Payouts",
        href: "/business",
        iconName: "IndianRupee",
        upcoming: true,
        badge: "Phase 7",
      },
    ],
  },
  admin: {
    title: "Administrator Console",
    subtitle: "Platform governance, business approvals, and system health monitoring.",
    accentLabel: "Governance Workspace",
    items: [
      { id: "overview", label: "Overview", href: "/admin", iconName: "LayoutDashboard" },
      {
        id: "approvals",
        label: "Business Approvals",
        href: "/admin",
        iconName: "BadgeCheck",
        upcoming: true,
        badge: "Phase 4",
      },
      {
        id: "categories",
        label: "Service Categories",
        href: "/admin",
        iconName: "Layers",
        upcoming: true,
        badge: "Phase 4",
      },
      {
        id: "reports",
        label: "Trust & Moderation",
        href: "/admin",
        iconName: "Flag",
        upcoming: true,
        badge: "Phase 9",
      },
      {
        id: "system",
        label: "API Health Status",
        href: "/admin",
        iconName: "Activity",
        upcoming: true,
        badge: "Phase 9",
      },
    ],
  },
};
