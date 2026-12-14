import { apiClient } from "@/services/api-client";
import type {
  AdminBusinessDetail,
  AdminBusinessListResponse,
  ApiResponse,
} from "@/types/api";

export function fetchAdminBusinesses(
  accessToken: string,
  params?: {
    status?: string;
    q?: string;
    district_id?: string;
    category_slug?: string;
    page?: number;
    page_size?: number;
  }
): Promise<ApiResponse<AdminBusinessListResponse>> {
  const sp = new URLSearchParams();
  if (params?.status) sp.set("status", params.status);
  if (params?.q) sp.set("q", params.q);
  if (params?.district_id) sp.set("district_id", params.district_id);
  if (params?.category_slug) sp.set("category_slug", params.category_slug);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.page_size) sp.set("page_size", String(params.page_size));
  const query = sp.toString() ? `?${sp.toString()}` : "";
  return apiClient.get<AdminBusinessListResponse>(`/admin/businesses${query}`, {
    accessToken,
    timeoutMs: 25000,
  });
}

export function fetchAdminBusinessDetail(
  accessToken: string,
  businessId: string
): Promise<ApiResponse<AdminBusinessDetail>> {
  return apiClient.get<AdminBusinessDetail>(`/admin/businesses/${encodeURIComponent(businessId)}`, {
    accessToken,
    timeoutMs: 25000,
  });
}

export function decideAdminDocument(
  accessToken: string,
  businessId: string,
  documentId: string,
  payload: {
    decision: "approved" | "rejected";
    rejection_reason?: string;
    internal_note?: string;
  }
): Promise<ApiResponse<AdminBusinessDetail>> {
  return apiClient.post<AdminBusinessDetail>(
    `/admin/businesses/${encodeURIComponent(businessId)}/documents/${encodeURIComponent(documentId)}/decision`,
    payload,
    { accessToken, timeoutMs: 25000 }
  );
}

export function decideAdminCategory(
  accessToken: string,
  businessId: string,
  categoryId: string,
  payload: {
    decision: "approved" | "correction_required" | "rejected" | "suspended";
    reason?: string;
    internal_note?: string;
  }
): Promise<ApiResponse<AdminBusinessDetail>> {
  return apiClient.post<AdminBusinessDetail>(
    `/admin/businesses/${encodeURIComponent(businessId)}/categories/${encodeURIComponent(categoryId)}/decision`,
    payload,
    { accessToken, timeoutMs: 25000 }
  );
}

export function transitionAdminBusiness(
  accessToken: string,
  businessId: string,
  payload: {
    action:
      | "start_review"
      | "request_correction"
      | "approve"
      | "reject"
      | "suspend"
      | "reinstate";
    reason?: string;
    internal_note?: string;
    approved_category_ids?: string[];
  }
): Promise<ApiResponse<AdminBusinessDetail>> {
  return apiClient.post<AdminBusinessDetail>(
    `/admin/businesses/${encodeURIComponent(businessId)}/decision`,
    payload,
    { accessToken, timeoutMs: 30000 }
  );
}

export function invalidateAdminPublicCache(
  accessToken: string
): Promise<ApiResponse<{ status: string }>> {
  return apiClient.post<{ status: string }>("/admin/cache/invalidate", undefined, {
    accessToken,
    timeoutMs: 15000,
  });
}
