import { SERVICE_CATEGORIES } from "@/constants/categories";
import type {
  DashboardNavItem,
  DashboardRole,
  FooterSection,
  NavItem,
  SocialPlatformConfig,
} from "@/types/navigation";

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
    href: "/#explore-karnataka",
    description: "Regional heritage, coastal, Malnad, and Western Ghats highlights.",
  },
  {
    id: "services",
    label: "Services",
    labelKn: "ಸೇವೆಗಳು",
    href: "/#services-preview",
    hasDropdown: true,
    description: "Eight curated tourism service categories across Karnataka.",
  },
  {
    id: "businesses",
    label: "Local Businesses",
    labelKn: "ಸ್ಥಳೀಯ ಉದ್ಯಮಗಳು",
    href: "/#local-businesses",
  },
  {
    id: "culture",
    label: "Culture and Heritage",
    labelKn: "ಸಂಸ್ಕೃತಿ ಮತ್ತು ಪರಂಪರೆ",
    href: "/#culture-heritage",
  },
  {
    id: "events",
    label: "Events",
    labelKn: "ಉತ್ಸವಗಳು",
    href: "/#events-preview",
  },
  {
    id: "trip-planner",
    label: "Trip Planner",
    labelKn: "ಪ್ರವಾಸ ಯೋಜಕ",
    href: "/#trip-planner-preview",
  },
] as const;

export const FOOTER_SECTIONS: readonly FooterSection[] = [
  {
    title: "Quick Navigation",
    links: [
      { label: "Home", href: "/" },
      { label: "Explore Karnataka", href: "/#explore-karnataka" },
      { label: "Local Businesses", href: "/#local-businesses" },
      { label: "Culture & Heritage", href: "/#culture-heritage" },
      { label: "Events (Phase 2+)", upcoming: true },
      { label: "Trip Planner (Phase 4+)", upcoming: true },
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
    title: "Portal & Legal",
    links: [
      { label: "About OoruNodi", href: "/#explore-karnataka" },
      { label: "Contact Directory (Upcoming)", upcoming: true },
      { label: "Privacy Policy (Upcoming)", upcoming: true },
      { label: "Terms of Service (Upcoming)", upcoming: true },
      { label: "Design System Showcase", href: "/design-system" },
    ],
  },
] as const;

/**
 * Social media links remain unconfigured in Phase 1 so no unverified handles
 * or invented external URLs are rendered.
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
        badge: "Phase 2",
      },
      {
        id: "bookings",
        label: "My Bookings",
        href: "/tourist",
        iconName: "CalendarCheck",
        upcoming: true,
        badge: "Phase 3",
      },
      {
        id: "itineraries",
        label: "Trip Planner",
        href: "/tourist",
        iconName: "Map",
        upcoming: true,
        badge: "Phase 4",
      },
      {
        id: "profile",
        label: "Profile & Preferences",
        href: "/tourist",
        iconName: "User",
        upcoming: true,
        badge: "Phase 2",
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
        badge: "Phase 2",
      },
      {
        id: "verification",
        label: "KYC Verification",
        href: "/business",
        iconName: "ShieldCheck",
        upcoming: true,
        badge: "Phase 2",
      },
      {
        id: "bookings",
        label: "Reservations",
        href: "/business",
        iconName: "ClipboardList",
        upcoming: true,
        badge: "Phase 3",
      },
      {
        id: "payouts",
        label: "Earnings & Payouts",
        href: "/business",
        iconName: "IndianRupee",
        upcoming: true,
        badge: "Phase 3",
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
        badge: "Phase 2",
      },
      {
        id: "categories",
        label: "Service Categories",
        href: "/admin",
        iconName: "Layers",
        upcoming: true,
        badge: "Phase 2",
      },
      {
        id: "reports",
        label: "Trust & Moderation",
        href: "/admin",
        iconName: "Flag",
        upcoming: true,
        badge: "Phase 3",
      },
      {
        id: "system",
        label: "API Health Status",
        href: "/admin",
        iconName: "Activity",
        upcoming: true,
        badge: "Phase 2",
      },
    ],
  },
};
