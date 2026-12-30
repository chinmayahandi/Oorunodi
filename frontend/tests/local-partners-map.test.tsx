import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { DistrictServicesBrowser } from "@/components/public/DistrictServicesBrowser";
import { KarnatakaDistrictsPartnerMap } from "@/components/public/KarnatakaDistrictsPartnerMap";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  KARNATAKA_DISTRICT_SHAPES,
  KARNATAKA_MAP_HEIGHT,
  KARNATAKA_MAP_WIDTH,
} from "@/data/karnataka-districts-map";
import { AuthProvider } from "@/hooks/use-auth";
import { LocaleProvider } from "@/hooks/use-locale";
import { ToastProvider } from "@/hooks/use-toast";
import type { PublicDistrictSummary, PublicServiceSummary } from "@/types/public";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
}));

const EXPECTED_31_SLUGS = [
  "bagalkot",
  "ballari",
  "belagavi",
  "bengaluru-rural",
  "bengaluru-urban",
  "bidar",
  "chamarajanagar",
  "chikkaballapur",
  "chikkamagaluru",
  "chitradurga",
  "dakshina-kannada",
  "davanagere",
  "dharwad",
  "gadag",
  "hassan",
  "haveri",
  "kalaburagi",
  "kodagu",
  "kolar",
  "koppal",
  "mandya",
  "mysuru",
  "raichur",
  "ramanagara",
  "shivamogga",
  "tumakuru",
  "udupi",
  "uttara-kannada",
  "vijayanagara",
  "vijayapura",
  "yadgir",
];

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <LocaleProvider>
      <AuthProvider>
        <ToastProvider>
          <TooltipProvider>{ui}</TooltipProvider>
        </ToastProvider>
      </AuthProvider>
    </LocaleProvider>
  );
}

const SAMPLE_DISTRICTS: PublicDistrictSummary[] = [
  {
    id: "dist-bagalkot",
    code: "KA-BGK",
    slug: "bagalkot",
    name: "Bagalkot",
    name_kn: null,
    region: "Kalyana Karnataka",
    overview: "Heritage caves of Badami and Pattadakal.",
    overview_kn: null,
    tourism_types: ["heritage"],
    cover_image_url: null,
    image_attribution: null,
    latitude: 16.18,
    longitude: 75.7,
    is_featured: false,
    destination_count: 3,
    business_count: 2,
  },
  {
    id: "dist-mysuru",
    code: "KA-MYS",
    slug: "mysuru",
    name: "Mysuru",
    name_kn: null,
    region: "Old Mysuru",
    overview: "Palace city and royal heritage capital.",
    overview_kn: null,
    tourism_types: ["heritage", "culture"],
    cover_image_url: null,
    image_attribution: null,
    latitude: 12.3,
    longitude: 76.65,
    is_featured: true,
    destination_count: 4,
    business_count: 0,
  },
  {
    id: "dist-vijayapura",
    code: "KA-VJP",
    slug: "vijayapura",
    name: "Vijayapura",
    name_kn: null,
    region: "Kalyana Karnataka",
    overview: "Home of Gol Gumbaz and Adil Shahi monuments.",
    overview_kn: null,
    tourism_types: ["heritage"],
    cover_image_url: null,
    image_attribution: null,
    latitude: 16.83,
    longitude: 75.71,
    is_featured: false,
    destination_count: 1,
    business_count: 0,
  },
  {
    id: "dist-blr-u",
    code: "KA-BLR",
    slug: "bengaluru-urban",
    name: "Bengaluru Urban",
    name_kn: null,
    region: "Old Mysuru",
    overview: "Garden city and cultural gateway.",
    overview_kn: null,
    tourism_types: ["culture", "food"],
    cover_image_url: null,
    image_attribution: null,
    latitude: 12.97,
    longitude: 77.59,
    is_featured: true,
    destination_count: 2,
    business_count: 0,
  },
];

const SAMPLE_SERVICES: PublicServiceSummary[] = [
  {
    id: "svc-stay-1",
    slug: "badami-heritage-villa",
    title: "Badami Sandstone Heritage Stay",
    title_kn: null,
    summary: "Quiet courtyard accommodation near Badami caves.",
    category_slug: "accommodation",
    category_name: "Accommodation",
    business_id: "biz-1",
    business_name: "Chalukya Stays",
    business_slug: "chalukya-stays",
    business_verified: true,
    district_name: "Bagalkot",
    district_slug: "bagalkot",
    locality: "Badami",
    primary_image_url: null,
    starting_price_paise: 240000,
    pricing_unit: "per_night",
    category_details: {},
  },
  {
    id: "svc-food-1",
    slug: "jolada-rotti-thali",
    title: "North Karnataka Jolada Rotti Kitchen",
    title_kn: null,
    summary: "Authentic wood-fired jolada rotti and yennegai meal.",
    category_slug: "local-food",
    category_name: "Local Food",
    business_id: "biz-2",
    business_name: "Halli Mane Kitchen",
    business_slug: "halli-mane-kitchen",
    business_verified: true,
    district_name: "Bagalkot",
    district_slug: "bagalkot",
    locality: "Aihole",
    primary_image_url: null,
    starting_price_paise: 35000,
    pricing_unit: "per_person",
    category_details: {},
  },
];

describe("Karnataka 31-district map shapes", () => {
  it("contains all 31 official Karnataka district slugs including Vijayanagara", () => {
    expect(KARNATAKA_DISTRICT_SHAPES).toHaveLength(31);
    const actualSlugs = KARNATAKA_DISTRICT_SHAPES.map((d) => d.slug).sort();
    expect(actualSlugs).toEqual([...EXPECTED_31_SLUGS].sort());

    for (const shape of KARNATAKA_DISTRICT_SHAPES) {
      expect(shape.path.startsWith("M")).toBe(true);
      expect(shape.labelX).toBeGreaterThan(0);
      expect(shape.labelX).toBeLessThan(KARNATAKA_MAP_WIDTH);
      expect(shape.labelY).toBeGreaterThan(0);
      expect(shape.labelY).toBeLessThan(KARNATAKA_MAP_HEIGHT);
    }
  });
});

describe("KarnatakaDistrictsPartnerMap", () => {
  it("renders all 31 districts with direct links, real DB counts, and zoom controls without category cards", () => {
    renderWithProviders(<KarnatakaDistrictsPartnerMap districts={SAMPLE_DISTRICTS} />);

    // Real total verified partner count (Bagalkot = 2)
    expect(screen.getByText("Verified Local Partners Across Karnataka")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /Interactive map of Karnataka with all 31 districts/i })
    ).toBeInTheDocument();

    // Every target example district navigates to /districts/<slug>
    expect(
      screen.getByRole("link", { name: /Mysuru District — 0 verified partners/i })
    ).toHaveAttribute("href", "/districts/mysuru");
    expect(
      screen.getByRole("link", { name: /Vijayapura District — 0 verified partners/i })
    ).toHaveAttribute("href", "/districts/vijayapura");
    expect(
      screen.getByRole("link", { name: /Bengaluru Urban District — 0 verified partners/i })
    ).toHaveAttribute("href", "/districts/bengaluru-urban");
    expect(
      screen.getByRole("link", { name: /Bagalkot District — 2 verified partners/i })
    ).toHaveAttribute("href", "/districts/bagalkot");

    // Hovering Mysuru updates active district status without modal popups
    const mysuruLink = screen.getByRole("link", {
      name: /Mysuru District — 0 verified partners/i,
    });
    expect(mysuruLink).toHaveAttribute("href", "/districts/mysuru");
    fireEvent.mouseEnter(mysuruLink);
    expect(screen.queryByLabelText("Select Karnataka District")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Filter districts by name")).not.toBeInTheDocument();

    // Zoom controls update scale and allow reset
    expect(screen.getByText("100%")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Zoom in map" }));
    expect(screen.getByText("140%")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reset map zoom" }));
    expect(screen.getByText("100%")).toBeInTheDocument();

    // Separate Stays..Rural category cards must not appear in the Local Partners section
    for (const removedCategory of ["Stays", "Guides", "Culture", "Food", "Adventure", "Transport", "Crafts", "Rural"]) {
      expect(screen.queryByRole("link", { name: removedCategory })).not.toBeInTheDocument();
    }
  });
});

describe("DistrictServicesBrowser", () => {
  it("shows exact empty partner state when no services exist in district", () => {
    renderWithProviders(<DistrictServicesBrowser districtName="Mysuru" services={[]} />);
    expect(
      screen.getByText("No local partners are currently available in this district.")
    ).toBeInTheDocument();
  });

  it("organizes services across the 8 categories and filters by category and search", () => {
    renderWithProviders(
      <DistrictServicesBrowser districtName="Bagalkot" services={SAMPLE_SERVICES} />
    );

    // 8 organized category tabs are present
    for (const label of [
      "Stays",
      "Guides",
      "Culture",
      "Food",
      "Adventure",
      "Transport",
      "Crafts",
      "Rural tourism",
    ]) {
      expect(screen.getByRole("tab", { name: new RegExp(`^${label}`, "i") })).toBeInTheDocument();
    }

    expect(screen.getByText("Badami Sandstone Heritage Stay")).toBeInTheDocument();
    expect(screen.getByText("North Karnataka Jolada Rotti Kitchen")).toBeInTheDocument();

    // Filter to Food tab
    fireEvent.click(screen.getByRole("tab", { name: /^Food/i }));
    expect(screen.queryByText("Badami Sandstone Heritage Stay")).not.toBeInTheDocument();
    expect(screen.getByText("North Karnataka Jolada Rotti Kitchen")).toBeInTheDocument();

    // Switch back to All Categories and search by keyword
    fireEvent.click(screen.getByRole("tab", { name: /^All Categories/i }));
    fireEvent.change(screen.getByLabelText("Search available services in Bagalkot"), {
      target: { value: "Badami" },
    });
    expect(screen.getByText("Badami Sandstone Heritage Stay")).toBeInTheDocument();
    expect(screen.queryByText("North Karnataka Jolada Rotti Kitchen")).not.toBeInTheDocument();
  });
});
