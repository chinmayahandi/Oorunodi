import type { LocaleCode } from "@/types/navigation";

export interface BilingualMessages {
  nav: {
    home: string;
    explore: string;
    services: string;
    businesses: string;
    culture: string;
    events: string;
    map: string;
    searchPlaceholder: string;
    login: string;
    register: string;
    registerBusiness: string;
    logout: string;
  };
  common: {
    exploreDistrict: string;
    exploreDestination: string;
    viewBusiness: string;
    viewDetails: string;
    exploreCategory: string;
    noResults: string;
    notAvailable: string;
    backToAll: string;
    previous: string;
    next: string;
    loading: string;
  };
  home: {
    heroTitle: string;
    heroSubtitle: string;
    exploreButton: string;
    categoriesEyebrow: string;
    categoriesTitle: string;
    districtsEyebrow: string;
    districtsTitle: string;
    destinationsEyebrow: string;
    destinationsTitle: string;
    cultureEyebrow: string;
    cultureTitle: string;
    businessesEyebrow: string;
    businessesTitle: string;
    eventsEyebrow: string;
    eventsTitle: string;
    whyEyebrow: string;
    whyTitle: string;
  };
}

export const DICTIONARY: Record<LocaleCode, BilingualMessages> = {
  en: {
    nav: {
      home: "Home",
      explore: "Explore Karnataka",
      services: "Services",
      businesses: "Local Businesses",
      culture: "Culture & Heritage",
      events: "Events",
      map: "Tourism Map",
      searchPlaceholder: "Search districts, destinations, crafts, or stays...",
      login: "Login",
      register: "Register",
      registerBusiness: "Register Your Business",
      logout: "Logout",
    },
    common: {
      exploreDistrict: "Explore District",
      exploreDestination: "Explore Destination",
      viewBusiness: "View Business",
      viewDetails: "View Details",
      exploreCategory: "Explore Services",
      noResults: "No published records matched your filter.",
      notAvailable: "Information not available",
      backToAll: "View All",
      previous: "Previous",
      next: "Next",
      loading: "Loading Karnataka tourism records...",
    },
    home: {
      heroTitle: "Discover the Real Karnataka.",
      heroSubtitle:
        "Explore verified local stays, heritage storytellers, traditional crafts, regional food, and cultural festivals across Karnataka's districts.",
      exploreButton: "Explore Karnataka",
      categoriesEyebrow: "Eight Tourism Pillars",
      categoriesTitle: "Explore by Service Category",
      districtsEyebrow: "Pilot & State Districts",
      districtsTitle: "Explore Karnataka by District",
      destinationsEyebrow: "Verified Destinations",
      destinationsTitle: "Popular Tourist Destinations",
      cultureEyebrow: "Living Traditions",
      cultureTitle: "Culture, Heritage & Regional Cuisine",
      businessesEyebrow: "Verified Local Partners",
      businessesTitle: "Featured Local Businesses",
      eventsEyebrow: "Festivals & Utsavas",
      eventsTitle: "Festivals and Cultural Events",
      whyEyebrow: "Why OoruNodi",
      whyTitle: "Built for Authentic Local Discovery",
    },
  },
  kn: {
    nav: {
      home: "ಮುಖಪುಟ",
      explore: "ಕರ್ನಾಟಕ ಅನ್ವೇಷಿಸಿ",
      services: "ಸೇವೆಗಳು",
      businesses: "ಸ್ಥಳೀಯ ಉದ್ಯಮಗಳು",
      culture: "ಸಂಸ್ಕೃತಿ ಮತ್ತು ಪರಂಪರೆ",
      events: "ಉತ್ಸವಗಳು",
      map: "ಪ್ರವಾಸಿ ನಕ್ಷೆ",
      searchPlaceholder: "ಜಿಲ್ಲೆಗಳು, ತಾಣಗಳು, ಕಲೆ ಅಥವಾ ಸೇವೆಗಳನ್ನು ಹುಡುಕಿ...",
      login: "ಲಾಗಿನ್",
      register: "ನೋಂದಣಿ",
      registerBusiness: "ಉದ್ಯಮ ನೋಂದಣಿ",
      logout: "ಲಾಗ್‌ಔಟ್",
    },
    common: {
      exploreDistrict: "ಜಿಲ್ಲೆ ವೀಕ್ಷಿಸಿ",
      exploreDestination: "ತಾಣ ವೀಕ್ಷಿಸಿ",
      viewBusiness: "ಉದ್ಯಮ ನೋಡಿ",
      viewDetails: "ವಿವರ ನೋಡಿ",
      exploreCategory: "ಸೇವೆಗಳನ್ನು ನೋಡಿ",
      noResults: "ನಿಮ್ಮ ಆಯ್ಕೆಗೆ ಯಾವುದೇ ಪ್ರಕಟಿತ ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ.",
      notAvailable: "ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ",
      backToAll: "ಎಲ್ಲವನ್ನೂ ನೋಡಿ",
      previous: "ಹಿಂದಿನದು",
      next: "ಮುಂದಿನದು",
      loading: "ಕರ್ನಾಟಕ ಪ್ರವಾಸೋದ್ಯಮ ಮಾಹಿತಿ ಲೋಡ್ ಆಗುತ್ತಿದೆ...",
    },
    home: {
      heroTitle: "ನಿಜವಾದ ಕರ್ನಾಟಕವನ್ನು ಅನ್ವೇಷಿಸಿ.",
      heroSubtitle:
        "ಕರ್ನಾಟಕದ ಜಿಲ್ಲೆಗಳಲ್ಲಿ ಸ್ಥಳೀಯ ವಸತಿ, ಪರಂಪರೆ ಮಾರ್ಗದರ್ಶಿಗಳು, ಸಾಂಪ್ರದಾಯಿಕ ಕಲೆ, ಪ್ರಾದೇಶಿಕ ಆಹಾರ ಮತ್ತು ಸಾಂಸ್ಕೃತಿಕ ಉತ್ಸವಗಳನ್ನು ಅನ್ವೇಷಿಸಿ.",
      exploreButton: "ಕರ್ನಾಟಕ ಅನ್ವೇಷಿಸಿ",
      categoriesEyebrow: "ಎಂಟು ಪ್ರವಾಸಿ ವಿಭಾಗಗಳು",
      categoriesTitle: "ಸೇವಾ ವಿಭಾಗದ ಮೂಲಕ ಹುಡುಕಿ",
      districtsEyebrow: "ಪ್ರಮುಖ ಜಿಲ್ಲೆಗಳು",
      districtsTitle: "ಜಿಲ್ಲೆಗಳ ಮೂಲಕ ಕರ್ನಾಟಕವನ್ನು ಅನ್ವೇಷಿಸಿ",
      destinationsEyebrow: "ಜನಪ್ರಿಯ ತಾಣಗಳು",
      destinationsTitle: "ಪ್ರಮುಖ ಪ್ರವಾಸಿ ತಾಣಗಳು",
      cultureEyebrow: "ಜೀವಂತ ಪರಂಪರೆ",
      cultureTitle: "ಸಂಸ್ಕೃತಿ, ಪರಂಪರೆ ಮತ್ತು ಪ್ರಾದೇಶಿಕ ಆಹಾರ",
      businessesEyebrow: "ಪರಿಶೀಲಿಸಿದ ಸ್ಥಳೀಯ ಉದ್ಯಮಗಳು",
      businessesTitle: "ಪ್ರಮುಖ ಸ್ಥಳೀಯ ಉದ್ಯಮಗಳು",
      eventsEyebrow: "ಉತ್ಸವಗಳು ಮತ್ತು ಜಾತ್ರೆಗಳು",
      eventsTitle: "ಸಾಂಸ್ಕೃತಿಕ ಉತ್ಸವಗಳು",
      whyEyebrow: "ಏಕೆ ಊರು ನೋಡಿ",
      whyTitle: "ಸ್ಥಳೀಯ ಪ್ರವಾಸೋದ್ಯಮದ ವಿಶ್ವಾಸಾರ್ಹ ವೇದಿಕೆ",
    },
  },
};

export function pickLocalizedText(
  locale: LocaleCode,
  english: string | null | undefined,
  kannada?: string | null
): string {
  if (locale === "kn" && kannada && kannada.trim()) {
    return kannada;
  }
  return english ?? "";
}

export function formatPaiseToInr(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return "Price on request";
  const rupees = Math.round(paise / 100);
  return `₹${rupees.toLocaleString("en-IN")}`;
}

export function formatEventDateAsiaKolkata(
  isoDate: string | null | undefined,
  confirmed: boolean,
  dateNote?: string | null
): string {
  if (!confirmed || !isoDate) {
    return dateNote || "Dates to be announced";
  }
  const parsed = new Date(`${isoDate}T00:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) {
    return dateNote || isoDate;
  }
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parsed);
}
