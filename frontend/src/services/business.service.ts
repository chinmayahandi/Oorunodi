import { apiClient } from "@/services/api-client";
import type {
  ApiResponse,
  BusinessOwnerDetail,
  BusinessSummary,
  CategoryFormConfig,
  OwnerNotificationRecord,
  OwnershipType,
} from "@/types/api";
import type { PaginatedData, PublicDistrictSummary, PublicTalukItem } from "@/types/public";

export interface BusinessLocationPayload {
  address_line_1: string;
  address_line_2?: string | null;
  locality: string;
  district_id: string | null;
  taluk_id: string | null;
  postal_code: string;
}

export interface BusinessCategorySelectionPayload {
  category_slug: string;
  is_primary: boolean;
  details: Record<string, unknown>;
}

export interface BusinessDraftCreatePayload {
  business_name: string;
  ownership_type?: OwnershipType | null;
  description?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  alternate_phone?: string | null;
  website_url?: string | null;
  location: BusinessLocationPayload;
  categories: BusinessCategorySelectionPayload[];
}

export type BusinessDraftUpdatePayload = Partial<BusinessDraftCreatePayload>;

let cachedCategorySchemasPromise: Promise<ApiResponse<CategoryFormConfig[]>> | null = null;
let cachedDistrictOptionsPromise: Promise<PublicDistrictSummary[]> | null = null;

export function fetchCategoryFormSchemas(): Promise<ApiResponse<CategoryFormConfig[]>> {
  if (!cachedCategorySchemasPromise) {
    cachedCategorySchemasPromise = apiClient
      .get<CategoryFormConfig[]>("/businesses/categories-schema", { timeoutMs: 25000 })
      .catch((err) => {
        cachedCategorySchemasPromise = null;
        throw err;
      });
  }
  return cachedCategorySchemasPromise;
}

export function fetchMyBusinesses(accessToken: string): Promise<ApiResponse<BusinessSummary[]>> {
  return apiClient.get<BusinessSummary[]>("/businesses/me", { accessToken, timeoutMs: 25000 });
}

export function fetchOwnedBusinessDetail(
  accessToken: string,
  businessId: string
): Promise<ApiResponse<BusinessOwnerDetail>> {
  return apiClient.get<BusinessOwnerDetail>(`/businesses/${encodeURIComponent(businessId)}`, {
    accessToken,
    timeoutMs: 25000,
  });
}

export function createBusinessDraft(
  accessToken: string,
  payload: BusinessDraftCreatePayload
): Promise<ApiResponse<BusinessOwnerDetail>> {
  return apiClient.post<BusinessOwnerDetail>("/businesses", payload, {
    accessToken,
    timeoutMs: 30000,
  });
}

export function updateBusinessDraft(
  accessToken: string,
  businessId: string,
  payload: BusinessDraftUpdatePayload
): Promise<ApiResponse<BusinessOwnerDetail>> {
  return apiClient.patch<BusinessOwnerDetail>(
    `/businesses/${encodeURIComponent(businessId)}`,
    payload,
    { accessToken, timeoutMs: 30000 }
  );
}

export function submitBusinessApplication(
  accessToken: string,
  businessId: string,
  submissionNotes?: string
): Promise<ApiResponse<BusinessOwnerDetail>> {
  return apiClient.post<BusinessOwnerDetail>(
    `/businesses/${encodeURIComponent(businessId)}/submit`,
    { submission_notes: submissionNotes?.trim() || null },
    { accessToken, timeoutMs: 30000 }
  );
}

export function fetchOwnerNotifications(
  accessToken: string
): Promise<ApiResponse<OwnerNotificationRecord[]>> {
  return apiClient.get<OwnerNotificationRecord[]>("/businesses/notifications/me", {
    accessToken,
    timeoutMs: 25000,
  });
}

export function markOwnerNotificationRead(
  accessToken: string,
  notificationId: string
): Promise<ApiResponse<{ read: boolean }>> {
  return apiClient.post<{ read: boolean }>(
    `/businesses/notifications/${encodeURIComponent(notificationId)}/read`,
    undefined,
    { accessToken, timeoutMs: 15000 }
  );
}

export function fetchAllDistrictOptions(): Promise<PublicDistrictSummary[]> {
  if (!cachedDistrictOptionsPromise) {
    cachedDistrictOptionsPromise = apiClient
      .get<PaginatedData<PublicDistrictSummary>>(
        "/public/districts?page=1&page_size=40&sort=alpha_asc",
        { timeoutMs: 25000 }
      )
      .then((res) => res.data.items)
      .catch((err) => {
        cachedDistrictOptionsPromise = null;
        throw err;
      });
  }
  return cachedDistrictOptionsPromise;
}

export async function fetchTalukOptions(districtId: string): Promise<PublicTalukItem[]> {
  if (!districtId) return [];
  const res = await apiClient.get<PublicTalukItem[]>(
    `/public/taluks?district_id=${encodeURIComponent(districtId)}`,
    { timeoutMs: 20000 }
  );
  return res.data;
}

export interface BusinessPublicProfileUpdatePayload {
  description?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  alternate_phone?: string | null;
  website_url?: string | null;
  address_line_1?: string | null;
  address_line_2?: string | null;
  locality?: string | null;
  postal_code?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export async function updateApprovedBusinessProfile(
  accessToken: string,
  businessId: string,
  payload: BusinessPublicProfileUpdatePayload
): Promise<ApiResponse<BusinessOwnerDetail>> {
  const res = await apiClient.patch<BusinessOwnerDetail>(
    `/businesses/${encodeURIComponent(businessId)}/profile`,
    payload,
    { accessToken, timeoutMs: 25000 }
  );
  if (typeof window !== "undefined") {
    void fetch("/api/revalidate", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ tags: ["public-businesses", "public-services", "public-home"] }),
    }).catch(() => undefined);
  }
  return res;
}
