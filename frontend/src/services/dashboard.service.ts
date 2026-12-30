import { env } from "@/config/env";
import { apiClient } from "@/services/api-client";
import type {
  AdminAttractionItem,
  AdminCategoryItem,
  AdminDestinationItem,
  AdminOverviewResponse,
  AdminReportResponse,
  AdminReportType,
  AdminTouristListItem,
  ApiResponse,
  BusinessDashboardOverviewResponse,
  OwnerNotificationRecord,
  PaginatedAdminAttractionResponse,
  PaginatedAdminAuditLogResponse,
  PaginatedAdminDestinationResponse,
  PaginatedAdminTouristResponse,
  SavedCollectionsResponse,
  SavedIdsResponse,
  TouristDashboardOverviewResponse,
} from "@/types/api";

// ---------------------------------------------------------------------------
// Administrator Console APIs
// ---------------------------------------------------------------------------

export function fetchAdminOverview(
  accessToken: string
): Promise<ApiResponse<AdminOverviewResponse>> {
  return apiClient.get<AdminOverviewResponse>("/admin/overview", {
    accessToken,
    timeoutMs: 25000,
  });
}

export function fetchAdminTourists(
  accessToken: string,
  params?: {
    q?: string;
    status?: string;
    page?: number;
    page_size?: number;
  }
): Promise<ApiResponse<PaginatedAdminTouristResponse>> {
  const sp = new URLSearchParams();
  if (params?.q) sp.set("q", params.q);
  if (params?.status) sp.set("status", params.status);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.page_size) sp.set("page_size", String(params.page_size));
  const query = sp.toString() ? `?${sp.toString()}` : "";
  return apiClient.get<PaginatedAdminTouristResponse>(`/admin/tourists${query}`, {
    accessToken,
    timeoutMs: 25000,
  });
}

export function updateAdminTouristStatus(
  accessToken: string,
  userId: string,
  payload: {
    account_status: "active" | "suspended";
    reason: string;
  }
): Promise<ApiResponse<AdminTouristListItem>> {
  return apiClient.patch<AdminTouristListItem>(
    `/admin/tourists/${encodeURIComponent(userId)}/status`,
    payload,
    { accessToken, timeoutMs: 25000 }
  );
}

export function fetchAdminCatalogDestinations(
  accessToken: string,
  params?: {
    q?: string;
    district_id?: string;
    status?: string;
    page?: number;
    page_size?: number;
  }
): Promise<ApiResponse<PaginatedAdminDestinationResponse>> {
  const sp = new URLSearchParams();
  if (params?.q) sp.set("q", params.q);
  if (params?.district_id) sp.set("district_id", params.district_id);
  if (params?.status) sp.set("status", params.status);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.page_size) sp.set("page_size", String(params.page_size));
  const query = sp.toString() ? `?${sp.toString()}` : "";
  return apiClient.get<PaginatedAdminDestinationResponse>(
    `/admin/catalog/destinations${query}`,
    { accessToken, timeoutMs: 25000 }
  );
}

export function createAdminDestination(
  accessToken: string,
  payload: {
    district_id: string;
    name: string;
    slug?: string;
    locality?: string | null;
    description: string;
    historical_info?: string | null;
    cultural_info?: string | null;
    best_time_to_visit?: string | null;
    tourism_types?: string[];
    latitude?: number | null;
    longitude?: number | null;
    publication_status?: "draft" | "published" | "archived";
    is_featured?: boolean;
  }
): Promise<ApiResponse<AdminDestinationItem>> {
  return apiClient.post<AdminDestinationItem>("/admin/catalog/destinations", payload, {
    accessToken,
    timeoutMs: 25000,
  });
}

export function updateAdminDestination(
  accessToken: string,
  destinationId: string,
  payload: Partial<{
    district_id: string;
    name: string;
    locality: string | null;
    description: string;
    historical_info: string | null;
    cultural_info: string | null;
    best_time_to_visit: string | null;
    tourism_types: string[];
    latitude: number | null;
    longitude: number | null;
    publication_status: "draft" | "published" | "archived";
    is_featured: boolean;
  }>
): Promise<ApiResponse<AdminDestinationItem>> {
  return apiClient.patch<AdminDestinationItem>(
    `/admin/catalog/destinations/${encodeURIComponent(destinationId)}`,
    payload,
    { accessToken, timeoutMs: 25000 }
  );
}

export function fetchAdminCatalogAttractions(
  accessToken: string,
  params?: {
    q?: string;
    destination_id?: string;
    district_id?: string;
    status?: string;
    page?: number;
    page_size?: number;
  }
): Promise<ApiResponse<PaginatedAdminAttractionResponse>> {
  const sp = new URLSearchParams();
  if (params?.q) sp.set("q", params.q);
  if (params?.destination_id) sp.set("destination_id", params.destination_id);
  if (params?.district_id) sp.set("district_id", params.district_id);
  if (params?.status) sp.set("status", params.status);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.page_size) sp.set("page_size", String(params.page_size));
  const query = sp.toString() ? `?${sp.toString()}` : "";
  return apiClient.get<PaginatedAdminAttractionResponse>(
    `/admin/catalog/attractions${query}`,
    { accessToken, timeoutMs: 25000 }
  );
}

export function createAdminAttraction(
  accessToken: string,
  payload: {
    destination_id: string;
    name: string;
    slug?: string;
    attraction_type?: string;
    summary?: string | null;
    description: string;
    visiting_hours?: string | null;
    entry_fees?: string | null;
    estimated_visit_minutes?: number | null;
    latitude?: number | null;
    longitude?: number | null;
    image_url?: string | null;
    cloudinary_public_id?: string | null;
    accessibility_info?: string | null;
    visitor_tips?: string | null;
    publication_status?: "draft" | "published" | "archived";
    is_featured?: boolean;
  }
): Promise<ApiResponse<AdminAttractionItem>> {
  return apiClient.post<AdminAttractionItem>("/admin/catalog/attractions", payload, {
    accessToken,
    timeoutMs: 25000,
  });
}

export function updateAdminAttraction(
  accessToken: string,
  attractionId: string,
  payload: Partial<{
    destination_id: string;
    name: string;
    attraction_type: string;
    summary: string | null;
    description: string;
    visiting_hours: string | null;
    entry_fees: string | null;
    estimated_visit_minutes: number | null;
    latitude: number | null;
    longitude: number | null;
    image_url: string | null;
    cloudinary_public_id: string | null;
    accessibility_info: string | null;
    visitor_tips: string | null;
    publication_status: "draft" | "published" | "archived";
    is_featured: boolean;
  }>
): Promise<ApiResponse<AdminAttractionItem>> {
  return apiClient.patch<AdminAttractionItem>(
    `/admin/catalog/attractions/${encodeURIComponent(attractionId)}`,
    payload,
    { accessToken, timeoutMs: 25000 }
  );
}

export function fetchAdminCatalogCategories(
  accessToken: string
): Promise<ApiResponse<AdminCategoryItem[]>> {
  return apiClient.get<AdminCategoryItem[]>("/admin/catalog/categories", {
    accessToken,
    timeoutMs: 20000,
  });
}

export function updateAdminCategory(
  accessToken: string,
  categoryId: string,
  payload: {
    name?: string;
    description?: string;
    is_active?: boolean;
  }
): Promise<ApiResponse<AdminCategoryItem>> {
  return apiClient.patch<AdminCategoryItem>(
    `/admin/catalog/categories/${encodeURIComponent(categoryId)}`,
    payload,
    { accessToken, timeoutMs: 20000 }
  );
}

export function fetchAdminReport(
  accessToken: string,
  params: {
    report_type: AdminReportType;
    start_date?: string;
    end_date?: string;
  }
): Promise<ApiResponse<AdminReportResponse>> {
  const sp = new URLSearchParams({ report_type: params.report_type });
  if (params.start_date) sp.set("start_date", params.start_date);
  if (params.end_date) sp.set("end_date", params.end_date);
  return apiClient.get<AdminReportResponse>(`/admin/reports?${sp.toString()}`, {
    accessToken,
    timeoutMs: 25000,
  });
}

export async function downloadAdminReportCsv(
  accessToken: string,
  params: {
    report_type: AdminReportType;
    start_date?: string;
    end_date?: string;
  }
): Promise<void> {
  const sp = new URLSearchParams({ report_type: params.report_type });
  if (params.start_date) sp.set("start_date", params.start_date);
  if (params.end_date) sp.set("end_date", params.end_date);

  const response = await fetch(`${env.apiUrl}/admin/reports/export?${sp.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error("Could not export report CSV.");
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `oorunodi-${params.report_type}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function fetchAdminAuditLogs(
  accessToken: string,
  params?: {
    event_type?: string;
    resource_type?: string;
    q?: string;
    start_date?: string;
    end_date?: string;
    page?: number;
    page_size?: number;
  }
): Promise<ApiResponse<PaginatedAdminAuditLogResponse>> {
  const sp = new URLSearchParams();
  if (params?.event_type) sp.set("event_type", params.event_type);
  if (params?.resource_type) sp.set("resource_type", params.resource_type);
  if (params?.q) sp.set("q", params.q);
  if (params?.start_date) sp.set("start_date", params.start_date);
  if (params?.end_date) sp.set("end_date", params.end_date);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.page_size) sp.set("page_size", String(params.page_size));
  const query = sp.toString() ? `?${sp.toString()}` : "";
  return apiClient.get<PaginatedAdminAuditLogResponse>(`/admin/audit-logs${query}`, {
    accessToken,
    timeoutMs: 25000,
  });
}

// ---------------------------------------------------------------------------
// Business Owner Dashboard Overview API
// ---------------------------------------------------------------------------

export function fetchBusinessDashboardOverview(
  accessToken: string
): Promise<ApiResponse<BusinessDashboardOverviewResponse>> {
  return apiClient.get<BusinessDashboardOverviewResponse>("/businesses/dashboard-overview", {
    accessToken,
    timeoutMs: 25000,
  });
}

// ---------------------------------------------------------------------------
// Tourist Dashboard, Saved Collections & Notifications APIs
// ---------------------------------------------------------------------------

export function fetchTouristDashboardOverview(
  accessToken: string
): Promise<ApiResponse<TouristDashboardOverviewResponse>> {
  return apiClient.get<TouristDashboardOverviewResponse>("/tourists/dashboard", {
    accessToken,
    timeoutMs: 25000,
    retries: 1,
  });
}

export function fetchTouristSaved(
  accessToken: string
): Promise<ApiResponse<SavedCollectionsResponse>> {
  return apiClient.get<SavedCollectionsResponse>("/tourists/saved", {
    accessToken,
    timeoutMs: 25000,
    retries: 1,
  });
}

export function fetchTouristSavedIds(
  accessToken: string
): Promise<ApiResponse<SavedIdsResponse>> {
  return apiClient.get<SavedIdsResponse>("/tourists/saved/ids", {
    accessToken,
    timeoutMs: 15000,
  });
}

export function saveTouristDestination(
  accessToken: string,
  destinationId: string
): Promise<ApiResponse<SavedIdsResponse>> {
  return apiClient.post<SavedIdsResponse>(
    `/tourists/saved/destinations/${encodeURIComponent(destinationId)}`,
    {},
    { accessToken, timeoutMs: 20000 }
  );
}

export function removeTouristDestination(
  accessToken: string,
  destinationId: string
): Promise<ApiResponse<SavedIdsResponse>> {
  return apiClient.request<SavedIdsResponse>(
    `/tourists/saved/destinations/${encodeURIComponent(destinationId)}`,
    { method: "DELETE", accessToken, timeoutMs: 20000 }
  );
}

export function saveTouristService(
  accessToken: string,
  serviceId: string
): Promise<ApiResponse<SavedIdsResponse>> {
  return apiClient.post<SavedIdsResponse>(
    `/tourists/saved/services/${encodeURIComponent(serviceId)}`,
    {},
    { accessToken, timeoutMs: 20000 }
  );
}

export function removeTouristService(
  accessToken: string,
  serviceId: string
): Promise<ApiResponse<SavedIdsResponse>> {
  return apiClient.request<SavedIdsResponse>(
    `/tourists/saved/services/${encodeURIComponent(serviceId)}`,
    { method: "DELETE", accessToken, timeoutMs: 20000 }
  );
}

let cachedTouristNotifications:
  | { token: string; expiresAt: number; value: ApiResponse<OwnerNotificationRecord[]> }
  | null = null;
let inflightTouristNotifications:
  | { token: string; promise: Promise<ApiResponse<OwnerNotificationRecord[]>> }
  | null = null;

export function clearTouristNotificationsCache(): void {
  cachedTouristNotifications = null;
  inflightTouristNotifications = null;
}

export function fetchTouristNotifications(
  accessToken: string
): Promise<ApiResponse<OwnerNotificationRecord[]>> {
  const now = Date.now();
  if (
    cachedTouristNotifications &&
    cachedTouristNotifications.token === accessToken &&
    cachedTouristNotifications.expiresAt > now
  ) {
    return Promise.resolve(cachedTouristNotifications.value);
  }
  if (inflightTouristNotifications && inflightTouristNotifications.token === accessToken) {
    return inflightTouristNotifications.promise;
  }

  const promise = apiClient
    .get<OwnerNotificationRecord[]>("/tourists/notifications", {
      accessToken,
      timeoutMs: 20000,
      retries: 1,
    })
    .then((res) => {
      cachedTouristNotifications = {
        token: accessToken,
        expiresAt: Date.now() + 12000,
        value: res,
      };
      return res;
    })
    .finally(() => {
      inflightTouristNotifications = null;
    });

  inflightTouristNotifications = { token: accessToken, promise };
  return promise;
}

export async function markTouristNotificationRead(
  accessToken: string,
  notificationId: string
): Promise<ApiResponse<{ read: boolean }>> {
  const res = await apiClient.post<{ read: boolean }>(
    `/tourists/notifications/${encodeURIComponent(notificationId)}/read`,
    {},
    { accessToken, timeoutMs: 15000 }
  );
  clearTouristNotificationsCache();
  return res;
}

export async function markAllTouristNotificationsRead(
  accessToken: string
): Promise<ApiResponse<{ updated_count: number }>> {
  const res = await apiClient.post<{ updated_count: number }>(
    "/tourists/notifications/read-all",
    {},
    { accessToken, timeoutMs: 15000 }
  );
  clearTouristNotificationsCache();
  return res;
}
