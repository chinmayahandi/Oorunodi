import { cache } from "react";

import { apiClient } from "@/services/api-client";
import type {
  ContactInquiryPayload,
  ContactInquiryResult,
  PaginatedData,
  PublicAttractionDetail,
  PublicAttractionSummary,
  PublicBusinessDetail,
  PublicBusinessSummary,
  PublicCategoryDetail,
  PublicCategoryItem,
  PublicCultureItem,
  PublicDestinationDetail,
  PublicDestinationSummary,
  PublicDistrictDetail,
  PublicDistrictSummary,
  PublicEventItem,
  PublicHomeData,
  PublicMapMarker,
  PublicSearchResultItem,
  PublicSearchSuggestion,
  PublicServiceDetail,
  PublicServiceSummary,
  PublicTalukItem,
} from "@/types/public";

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      sp.set(k, String(v));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : "";
}

const fetchCachedHome = cache(async (): Promise<PublicHomeData | null> => {
  try {
    const res = await apiClient.get<PublicHomeData>("/public/home", {
      next: { revalidate: 600, tags: ["public-home"] },
    });
    return res.data;
  } catch {
    return null;
  }
});

export async function getPublicHome(): Promise<PublicHomeData | null> {
  return fetchCachedHome();
}

const fetchDistrictsByQuery = cache(
  async (query: string): Promise<PaginatedData<PublicDistrictSummary> | null> => {
    try {
      const res = await apiClient.get<PaginatedData<PublicDistrictSummary>>(
        `/public/districts${query}`,
        { next: { revalidate: 86400, tags: ["public-districts"] } }
      );
      return res.data;
    } catch {
      return null;
    }
  }
);

export async function getPublicDistricts(params?: {
  q?: string;
  region?: string;
  tourism_type?: string;
  featured?: boolean;
  sort?: string;
  page?: number;
  page_size?: number;
}): Promise<PaginatedData<PublicDistrictSummary> | null> {
  return fetchDistrictsByQuery(qs(params ?? {}));
}

export const getPublicDistrictDetail = cache(
  async (slug: string): Promise<PublicDistrictDetail | null> => {
    try {
      const res = await apiClient.get<PublicDistrictDetail>(
        `/public/districts/${encodeURIComponent(slug)}`,
        { next: { revalidate: 60, tags: ["public-districts", `district-${slug}`] } }
      );
      return res.data;
    } catch {
      return null;
    }
  }
);

export const getPublicTaluks = cache(
  async (districtSlug?: string): Promise<PublicTalukItem[]> => {
    try {
      const res = await apiClient.get<PublicTalukItem[]>(
        `/public/taluks${qs({ district_slug: districtSlug })}`,
        { next: { revalidate: 86400, tags: ["public-districts"] } }
      );
      return res.data;
    } catch {
      return [];
    }
  }
);

const fetchDestinationsByQuery = cache(
  async (query: string): Promise<PaginatedData<PublicDestinationSummary> | null> => {
    try {
      const res = await apiClient.get<PaginatedData<PublicDestinationSummary>>(
        `/public/destinations${query}`,
        { next: { revalidate: 3600, tags: ["public-destinations"] } }
      );
      return res.data;
    } catch {
      return null;
    }
  }
);

export async function getPublicDestinations(params?: {
  q?: string;
  district?: string;
  taluk_id?: string;
  tourism_type?: string;
  featured?: boolean;
  page?: number;
  page_size?: number;
}): Promise<PaginatedData<PublicDestinationSummary> | null> {
  return fetchDestinationsByQuery(qs(params ?? {}));
}

export const getPublicDestinationDetail = cache(
  async (
    slug: string,
    params?: { start_date?: string; end_date?: string; travelers?: number }
  ): Promise<PublicDestinationDetail | null> => {
    try {
      const suffix = qs(params ?? {});
      const hasFilters = Boolean(suffix);
      const res = await apiClient.get<PublicDestinationDetail>(
        `/public/destinations/${encodeURIComponent(slug)}${suffix}`,
        hasFilters
          ? { cache: "no-store", timeoutMs: 15000 }
          : { next: { revalidate: 60, tags: ["public-destinations", `destination-${slug}`] } }
      );
      return res.data;
    } catch {
      return null;
    }
  }
);

export async function getPublicAttractions(params?: {
  destination_id?: string;
  district?: string;
  q?: string;
  page?: number;
  page_size?: number;
}): Promise<PaginatedData<PublicAttractionSummary> | null> {
  try {
    const res = await apiClient.get<PaginatedData<PublicAttractionSummary>>(
      `/public/attractions${qs(params ?? {})}`,
      { next: { revalidate: 60, tags: ["public-destinations"] } }
    );
    return res.data;
  } catch {
    return null;
  }
}

export const getPublicAttractionDetail = cache(
  async (
    slug: string,
    params?: { start_date?: string; end_date?: string; travelers?: number }
  ): Promise<PublicAttractionDetail | null> => {
    try {
      const suffix = qs(params ?? {});
      const hasFilters = Boolean(suffix);
      const res = await apiClient.get<PublicAttractionDetail>(
        `/public/attractions/${encodeURIComponent(slug)}${suffix}`,
        hasFilters
          ? { cache: "no-store", timeoutMs: 15000 }
          : { next: { revalidate: 60, tags: ["public-destinations", `attraction-${slug}`] } }
      );
      return res.data;
    } catch {
      return null;
    }
  }
);

export const getPublicCategories = cache(async (): Promise<PublicCategoryItem[]> => {
  try {
    const res = await apiClient.get<PublicCategoryItem[]>("/public/categories", {
      next: { revalidate: 86400, tags: ["public-categories"] },
    });
    return res.data;
  } catch {
    return [];
  }
});

const fetchCategoryDetailByPath = cache(
  async (path: string): Promise<PublicCategoryDetail | null> => {
    try {
      const res = await apiClient.get<PublicCategoryDetail>(path, {
        next: { revalidate: 180, tags: ["public-categories", "public-services"] },
      });
      return res.data;
    } catch {
      return null;
    }
  }
);

export async function getPublicCategoryDetail(
  slug: string,
  params?: {
    q?: string;
    district?: string;
    min_price_paise?: number;
    max_price_paise?: number;
    page?: number;
    page_size?: number;
  }
): Promise<PublicCategoryDetail | null> {
  return fetchCategoryDetailByPath(`/public/categories/${encodeURIComponent(slug)}${qs(params ?? {})}`);
}

const fetchServicesByQuery = cache(
  async (query: string): Promise<PaginatedData<PublicServiceSummary> | null> => {
    try {
      const res = await apiClient.get<PaginatedData<PublicServiceSummary>>(
        `/public/services${query}`,
        { next: { revalidate: 180, tags: ["public-services"] } }
      );
      return res.data;
    } catch {
      return null;
    }
  }
);

export async function getPublicServices(params?: {
  category?: string;
  district?: string;
  q?: string;
  min_price_paise?: number;
  max_price_paise?: number;
  min_rating?: number;
  available_date?: string;
  difficulty?: string;
  language?: string;
  capacity?: number;
  page?: number;
  page_size?: number;
}): Promise<PaginatedData<PublicServiceSummary> | null> {
  return fetchServicesByQuery(qs(params ?? {}));
}

export const getPublicServiceDetail = cache(
  async (slug: string): Promise<PublicServiceDetail | null> => {
    try {
      const res = await apiClient.get<PublicServiceDetail>(
        `/public/services/${encodeURIComponent(slug)}`,
        { next: { revalidate: 180, tags: ["public-services", `service-${slug}`] } }
      );
      return res.data;
    } catch {
      return null;
    }
  }
);

const fetchBusinessesByQuery = cache(
  async (query: string): Promise<PaginatedData<PublicBusinessSummary> | null> => {
    try {
      const res = await apiClient.get<PaginatedData<PublicBusinessSummary>>(
        `/public/businesses${query}`,
        { next: { revalidate: 180, tags: ["public-businesses"] } }
      );
      return res.data;
    } catch {
      return null;
    }
  }
);

export async function getPublicBusinesses(params?: {
  q?: string;
  district?: string;
  category?: string;
  min_rating?: number;
  page?: number;
  page_size?: number;
}): Promise<PaginatedData<PublicBusinessSummary> | null> {
  return fetchBusinessesByQuery(qs(params ?? {}));
}

export const getPublicBusinessDetail = cache(
  async (slug: string): Promise<PublicBusinessDetail | null> => {
    try {
      const res = await apiClient.get<PublicBusinessDetail>(
        `/public/businesses/${encodeURIComponent(slug)}`,
        { next: { revalidate: 180, tags: ["public-businesses", `business-${slug}`] } }
      );
      return res.data;
    } catch {
      return null;
    }
  }
);

const fetchCultureByQuery = cache(
  async (query: string): Promise<PaginatedData<PublicCultureItem> | null> => {
    try {
      const res = await apiClient.get<PaginatedData<PublicCultureItem>>(
        `/public/culture${query}`,
        { next: { revalidate: 3600, tags: ["public-culture"] } }
      );
      return res.data;
    } catch {
      return null;
    }
  }
);

export async function getPublicCulture(params?: {
  category?: string;
  region?: string;
  district?: string;
  q?: string;
  page?: number;
  page_size?: number;
}): Promise<PaginatedData<PublicCultureItem> | null> {
  return fetchCultureByQuery(qs(params ?? {}));
}

const fetchEventsByQuery = cache(
  async (query: string): Promise<PaginatedData<PublicEventItem> | null> => {
    try {
      const res = await apiClient.get<PaginatedData<PublicEventItem>>(
        `/public/events${query}`,
        { next: { revalidate: 600, tags: ["public-events"] } }
      );
      return res.data;
    } catch {
      return null;
    }
  }
);

export async function getPublicEvents(params?: {
  district?: string;
  event_type?: string;
  timeframe?: string;
  q?: string;
  page?: number;
  page_size?: number;
}): Promise<PaginatedData<PublicEventItem> | null> {
  return fetchEventsByQuery(qs(params ?? {}));
}

export const getPublicEventDetail = cache(async (slug: string): Promise<PublicEventItem | null> => {
  try {
    const res = await apiClient.get<PublicEventItem>(
      `/public/events/${encodeURIComponent(slug)}`,
      { next: { revalidate: 600, tags: ["public-events", `event-${slug}`] } }
    );
    return res.data;
  } catch {
    return null;
  }
});

const fetchSearchByQuery = cache(
  async (query: string): Promise<PaginatedData<PublicSearchResultItem> | null> => {
    try {
      const res = await apiClient.get<PaginatedData<PublicSearchResultItem>>(
        `/public/search${query}`,
        { next: { revalidate: 120, tags: ["public-search"] } }
      );
      return res.data;
    } catch {
      return null;
    }
  }
);

export async function searchPublicContent(params: {
  q?: string;
  entity_type?: string;
  district?: string;
  category?: string;
  min_price_paise?: number;
  max_price_paise?: number;
  min_rating?: number;
  available_date?: string;
  capacity?: number;
  sort?: string;
  page?: number;
  page_size?: number;
}): Promise<PaginatedData<PublicSearchResultItem> | null> {
  return fetchSearchByQuery(qs(params));
}

export async function getSearchSuggestions(
  q: string,
  signal?: AbortSignal
): Promise<PublicSearchSuggestion[]> {
  if (q.trim().length < 2) return [];
  try {
    const res = await apiClient.get<PublicSearchSuggestion[]>(
      `/public/search/suggestions${qs({ q: q.trim(), limit: 8 })}`,
      { signal, cache: "no-store", timeoutMs: 5000 }
    );
    return res.data;
  } catch {
    return [];
  }
}

const fetchMapLocationsByQuery = cache(async (query: string): Promise<PublicMapMarker[]> => {
  try {
    const res = await apiClient.get<PublicMapMarker[]>(
      `/public/map/locations${query}`,
      { next: { revalidate: 300, tags: ["public-destinations", "public-businesses", "public-services"] } }
    );
    return res.data;
  } catch {
    return [];
  }
});

export async function getMapLocations(
  params?:
    | string
    | {
        district?: string;
        category?: string;
        marker_type?: string;
      }
): Promise<PublicMapMarker[]> {
  const queryObj =
    typeof params === "string"
      ? { district: params }
      : params ?? {};
  return fetchMapLocationsByQuery(qs(queryObj));
}

export async function submitContactInquiry(
  payload: ContactInquiryPayload
): Promise<ContactInquiryResult> {
  const res = await apiClient.post<ContactInquiryResult>("/public/contact", payload);
  return res.data;
}
