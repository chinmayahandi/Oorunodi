import { apiClient } from "@/services/api-client";
import type {
  ContactInquiryPayload,
  ContactInquiryResult,
  PaginatedData,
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

export async function getPublicHome(): Promise<PublicHomeData | null> {
  try {
    const res = await apiClient.get<PublicHomeData>("/public/home");
    return res.data;
  } catch {
    return null;
  }
}

export async function getPublicDistricts(params?: {
  q?: string;
  region?: string;
  tourism_type?: string;
  featured?: boolean;
  sort?: string;
  page?: number;
  page_size?: number;
}): Promise<PaginatedData<PublicDistrictSummary> | null> {
  try {
    const res = await apiClient.get<PaginatedData<PublicDistrictSummary>>(
      `/public/districts${qs(params ?? {})}`
    );
    return res.data;
  } catch {
    return null;
  }
}

export async function getPublicDistrictDetail(slug: string): Promise<PublicDistrictDetail | null> {
  try {
    const res = await apiClient.get<PublicDistrictDetail>(`/public/districts/${encodeURIComponent(slug)}`);
    return res.data;
  } catch {
    return null;
  }
}

export async function getPublicTaluks(districtSlug?: string): Promise<PublicTalukItem[]> {
  try {
    const res = await apiClient.get<PublicTalukItem[]>(
      `/public/taluks${qs({ district_slug: districtSlug })}`
    );
    return res.data;
  } catch {
    return [];
  }
}

export async function getPublicDestinations(params?: {
  q?: string;
  district?: string;
  taluk_id?: string;
  tourism_type?: string;
  featured?: boolean;
  page?: number;
  page_size?: number;
}): Promise<PaginatedData<PublicDestinationSummary> | null> {
  try {
    const res = await apiClient.get<PaginatedData<PublicDestinationSummary>>(
      `/public/destinations${qs(params ?? {})}`
    );
    return res.data;
  } catch {
    return null;
  }
}

export async function getPublicDestinationDetail(slug: string): Promise<PublicDestinationDetail | null> {
  try {
    const res = await apiClient.get<PublicDestinationDetail>(
      `/public/destinations/${encodeURIComponent(slug)}`
    );
    return res.data;
  } catch {
    return null;
  }
}

export async function getPublicCategories(): Promise<PublicCategoryItem[]> {
  try {
    const res = await apiClient.get<PublicCategoryItem[]>("/public/categories");
    return res.data;
  } catch {
    return [];
  }
}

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
  try {
    const res = await apiClient.get<PublicCategoryDetail>(
      `/public/categories/${encodeURIComponent(slug)}${qs(params ?? {})}`
    );
    return res.data;
  } catch {
    return null;
  }
}

export async function getPublicServices(params?: {
  category?: string;
  district?: string;
  q?: string;
  min_price_paise?: number;
  max_price_paise?: number;
  difficulty?: string;
  language?: string;
  capacity?: number;
  page?: number;
  page_size?: number;
}): Promise<PaginatedData<PublicServiceSummary> | null> {
  try {
    const res = await apiClient.get<PaginatedData<PublicServiceSummary>>(
      `/public/services${qs(params ?? {})}`
    );
    return res.data;
  } catch {
    return null;
  }
}

export async function getPublicServiceDetail(slug: string): Promise<PublicServiceDetail | null> {
  try {
    const res = await apiClient.get<PublicServiceDetail>(
      `/public/services/${encodeURIComponent(slug)}`
    );
    return res.data;
  } catch {
    return null;
  }
}

export async function getPublicBusinesses(params?: {
  q?: string;
  district?: string;
  category?: string;
  min_rating?: number;
  page?: number;
  page_size?: number;
}): Promise<PaginatedData<PublicBusinessSummary> | null> {
  try {
    const res = await apiClient.get<PaginatedData<PublicBusinessSummary>>(
      `/public/businesses${qs(params ?? {})}`
    );
    return res.data;
  } catch {
    return null;
  }
}

export async function getPublicBusinessDetail(slug: string): Promise<PublicBusinessDetail | null> {
  try {
    const res = await apiClient.get<PublicBusinessDetail>(
      `/public/businesses/${encodeURIComponent(slug)}`
    );
    return res.data;
  } catch {
    return null;
  }
}

export async function getPublicCulture(params?: {
  category?: string;
  region?: string;
  district?: string;
  q?: string;
  page?: number;
  page_size?: number;
}): Promise<PaginatedData<PublicCultureItem> | null> {
  try {
    const res = await apiClient.get<PaginatedData<PublicCultureItem>>(
      `/public/culture${qs(params ?? {})}`
    );
    return res.data;
  } catch {
    return null;
  }
}

export async function getPublicEvents(params?: {
  district?: string;
  event_type?: string;
  timeframe?: string;
  q?: string;
  page?: number;
  page_size?: number;
}): Promise<PaginatedData<PublicEventItem> | null> {
  try {
    const res = await apiClient.get<PaginatedData<PublicEventItem>>(
      `/public/events${qs(params ?? {})}`
    );
    return res.data;
  } catch {
    return null;
  }
}

export async function getPublicEventDetail(slug: string): Promise<PublicEventItem | null> {
  try {
    const res = await apiClient.get<PublicEventItem>(
      `/public/events/${encodeURIComponent(slug)}`
    );
    return res.data;
  } catch {
    return null;
  }
}

export async function searchPublicContent(params: {
  q?: string;
  entity_type?: string;
  district?: string;
  category?: string;
  sort?: string;
  page?: number;
  page_size?: number;
}): Promise<PaginatedData<PublicSearchResultItem> | null> {
  try {
    const res = await apiClient.get<PaginatedData<PublicSearchResultItem>>(
      `/public/search${qs(params)}`
    );
    return res.data;
  } catch {
    return null;
  }
}

export async function getSearchSuggestions(
  q: string,
  signal?: AbortSignal
): Promise<PublicSearchSuggestion[]> {
  if (q.trim().length < 2) return [];
  try {
    const res = await apiClient.get<PublicSearchSuggestion[]>(
      `/public/search/suggestions${qs({ q: q.trim(), limit: 8 })}`,
      { signal }
    );
    return res.data;
  } catch {
    return [];
  }
}

export async function getMapLocations(district?: string): Promise<PublicMapMarker[]> {
  try {
    const res = await apiClient.get<PublicMapMarker[]>(
      `/public/map/locations${qs({ district })}`
    );
    return res.data;
  } catch {
    return [];
  }
}

export async function submitContactInquiry(
  payload: ContactInquiryPayload
): Promise<ContactInquiryResult> {
  const res = await apiClient.post<ContactInquiryResult>("/public/contact", payload);
  return res.data;
}
