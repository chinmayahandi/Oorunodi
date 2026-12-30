import { apiClient } from "@/services/api-client";
import type {
  AdminServiceModerationAction,
  ApiResponse,
  AvailabilityMode,
  AvailabilitySlotItem,
  EligibleBusinessCategoryContext,
  PaginatedServiceListResponse,
  PricingUnitType,
  ServiceDetailOut,
  ServiceStatusAction,
} from "@/types/api";

export const PRICING_UNIT_LABELS: Record<PricingUnitType, string> = {
  per_night: "Per Night",
  per_person: "Per Person",
  per_group: "Per Group",
  per_day: "Per Day",
  per_trip: "Per Trip",
  per_item: "Per Item",
  per_hour: "Per Hour",
  per_km: "Per Kilometre",
  per_meal: "Per Meal",
  per_session: "Per Session",
};

export const CATEGORY_ALLOWED_PRICING_UNITS: Record<string, PricingUnitType[]> = {
  accommodation: ["per_night"],
  "tourist-guides": ["per_hour", "per_day", "per_group", "per_person"],
  "cultural-activities": ["per_person", "per_group", "per_session"],
  "local-food": ["per_meal", "per_person"],
  "adventure-tourism": ["per_person", "per_session"],
  transportation: ["per_km", "per_hour", "per_day", "per_trip"],
  handicrafts: ["per_item"],
  "rural-tourism": ["per_person", "per_group", "per_session"],
};

export const CATEGORY_DEFAULT_AVAILABILITY_MODE: Record<string, AvailabilityMode> = {
  accommodation: "room_inventory",
  "tourist-guides": "date_time_slots",
  "cultural-activities": "scheduled_sessions",
  "local-food": "operating_hours",
  "adventure-tourism": "scheduled_sessions",
  transportation: "vehicle_inventory",
  handicrafts: "product_stock",
  "rural-tourism": "rural_sessions",
};

export const AVAILABILITY_MODE_LABELS: Record<AvailabilityMode, string> = {
  room_inventory: "Room Inventory by Date",
  date_time_slots: "Available Dates & Time Slots",
  scheduled_sessions: "Scheduled Sessions & Capacity",
  operating_hours: "Operating Hours & Meal Capacity",
  vehicle_inventory: "Vehicle Inventory & Schedules",
  product_stock: "Product Stock & Readiness",
  rural_sessions: "Dates, Sessions & Visitor Capacity",
};

export const WEEKDAY_OPTIONS = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 7, label: "Sun" },
] as const;

export function computeDiscountPercent(basePaise: number, discountedPaise?: number | null): number {
  if (
    discountedPaise === null ||
    discountedPaise === undefined ||
    basePaise <= 0 ||
    discountedPaise >= basePaise
  ) {
    return 0;
  }
  return Math.floor(((basePaise - discountedPaise) * 100) / basePaise);
}

export interface ServicePricingTierPayload {
  pricing_label: string;
  unit_type: PricingUnitType;
  base_amount_paise: number;
  discounted_amount_paise?: number | null;
  min_participants: number;
  max_participants?: number | null;
  tax_rate_bps?: number;
  is_active?: boolean;
}

export interface SeasonalPricingPayload {
  season_name: string;
  start_date: string;
  end_date: string;
  price_paise: number;
  discounted_amount_paise?: number | null;
  priority: number;
  is_active?: boolean;
}

export interface ServiceAvailabilityPayload {
  availability_mode?: AvailabilityMode;
  timezone?: "Asia/Kolkata";
  available_weekdays: number[];
  operating_start_time?: string | null;
  operating_end_time?: string | null;
  time_slots: AvailabilitySlotItem[];
  default_capacity: number;
  is_temporarily_unavailable: boolean;
  unavailability_reason?: string | null;
  date_overrides: Array<{
    available_date: string;
    total_capacity: number;
    is_blocked: boolean;
    start_time?: string | null;
    end_time?: string | null;
    notes?: string | null;
  }>;
}

export interface ServiceCreatePayload {
  business_id: string;
  category_slug: string;
  title: string;
  summary?: string | null;
  description?: string | null;
  district_id?: string | null;
  locality?: string | null;
  location_label?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  included_items?: string[];
  excluded_items?: string[];
  category_details: Record<string, unknown>;
  pricing?: ServicePricingTierPayload[];
  seasonal_pricing?: SeasonalPricingPayload[];
  availability?: ServiceAvailabilityPayload;
}

export function fetchEligibleServiceContexts(
  accessToken: string
): Promise<ApiResponse<EligibleBusinessCategoryContext[]>> {
  return apiClient.get<EligibleBusinessCategoryContext[]>("/services/eligible-contexts", {
    accessToken,
    timeoutMs: 25000,
  });
}

export function fetchMyServices(
  accessToken: string,
  params?: {
    business_id?: string;
    category_slug?: string;
    status?: string;
    q?: string;
    page?: number;
    page_size?: number;
  }
): Promise<ApiResponse<PaginatedServiceListResponse>> {
  const sp = new URLSearchParams();
  if (params?.business_id) sp.set("business_id", params.business_id);
  if (params?.category_slug) sp.set("category_slug", params.category_slug);
  if (params?.status) sp.set("status", params.status);
  if (params?.q) sp.set("q", params.q);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.page_size) sp.set("page_size", String(params.page_size));
  const query = sp.toString() ? `?${sp.toString()}` : "";
  return apiClient.get<PaginatedServiceListResponse>(`/services/me${query}`, {
    accessToken,
    timeoutMs: 25000,
  });
}

async function triggerPublicRevalidate(accessToken: string, tags: string[]): Promise<void> {
  if (typeof window === "undefined") return;
  await fetch("/api/revalidate", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ tags }),
  }).catch(() => undefined);
}

export function fetchMyServiceDetail(
  accessToken: string,
  serviceId: string
): Promise<ApiResponse<ServiceDetailOut>> {
  return apiClient.get<ServiceDetailOut>(`/services/${encodeURIComponent(serviceId)}`, {
    accessToken,
    timeoutMs: 25000,
  });
}

export function createBusinessService(
  accessToken: string,
  payload: ServiceCreatePayload
): Promise<ApiResponse<ServiceDetailOut>> {
  return apiClient.post<ServiceDetailOut>("/services", payload, {
    accessToken,
    timeoutMs: 30000,
  });
}

export async function updateBusinessService(
  accessToken: string,
  serviceId: string,
  payload: Partial<Omit<ServiceCreatePayload, "business_id" | "category_slug">>
): Promise<ApiResponse<ServiceDetailOut>> {
  const res = await apiClient.patch<ServiceDetailOut>(
    `/services/${encodeURIComponent(serviceId)}`,
    payload,
    { accessToken, timeoutMs: 30000 }
  );
  if (res.data.publication_status === "published") {
    void triggerPublicRevalidate(accessToken, ["public-services", "public-home", "public-search"]);
  }
  return res;
}

export async function updateServicePricing(
  accessToken: string,
  serviceId: string,
  payload: {
    pricing: ServicePricingTierPayload[];
    seasonal_pricing: SeasonalPricingPayload[];
  }
): Promise<ApiResponse<ServiceDetailOut>> {
  const res = await apiClient.put<ServiceDetailOut>(
    `/services/${encodeURIComponent(serviceId)}/pricing`,
    payload,
    { accessToken, timeoutMs: 25000 }
  );
  if (res.data.publication_status === "published") {
    void triggerPublicRevalidate(accessToken, ["public-services", "public-home"]);
  }
  return res;
}

export async function updateServiceAvailability(
  accessToken: string,
  serviceId: string,
  payload: ServiceAvailabilityPayload
): Promise<ApiResponse<ServiceDetailOut>> {
  const res = await apiClient.put<ServiceDetailOut>(
    `/services/${encodeURIComponent(serviceId)}/availability`,
    payload,
    { accessToken, timeoutMs: 25000 }
  );
  if (res.data.publication_status === "published") {
    void triggerPublicRevalidate(accessToken, ["public-services", "public-home"]);
  }
  return res;
}

export async function manageServiceImages(
  accessToken: string,
  serviceId: string,
  payload: {
    cover_image_id?: string | null;
    ordered_image_ids?: string[] | null;
    remove_image_id?: string | null;
  }
): Promise<ApiResponse<ServiceDetailOut>> {
  const res = await apiClient.patch<ServiceDetailOut>(
    `/services/${encodeURIComponent(serviceId)}/images`,
    payload,
    { accessToken, timeoutMs: 25000 }
  );
  if (res.data.publication_status === "published") {
    void triggerPublicRevalidate(accessToken, ["public-services", "public-home"]);
  }
  return res;
}

export async function transitionServiceStatus(
  accessToken: string,
  serviceId: string,
  action: ServiceStatusAction
): Promise<ApiResponse<ServiceDetailOut>> {
  const res = await apiClient.post<ServiceDetailOut>(
    `/services/${encodeURIComponent(serviceId)}/status`,
    { action },
    { accessToken, timeoutMs: 25000 }
  );
  void triggerPublicRevalidate(accessToken, [
    "public-services",
    "public-categories",
    "public-home",
    "public-search",
  ]);
  return res;
}

export function fetchAdminServices(
  accessToken: string,
  params?: {
    business_id?: string;
    category_slug?: string;
    status?: string;
    q?: string;
    page?: number;
    page_size?: number;
  }
): Promise<ApiResponse<PaginatedServiceListResponse>> {
  const sp = new URLSearchParams();
  if (params?.business_id) sp.set("business_id", params.business_id);
  if (params?.category_slug) sp.set("category_slug", params.category_slug);
  if (params?.status) sp.set("status", params.status);
  if (params?.q) sp.set("q", params.q);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.page_size) sp.set("page_size", String(params.page_size));
  const query = sp.toString() ? `?${sp.toString()}` : "";
  return apiClient.get<PaginatedServiceListResponse>(`/admin/services${query}`, {
    accessToken,
    timeoutMs: 25000,
  });
}

export function fetchAdminServiceDetail(
  accessToken: string,
  serviceId: string
): Promise<ApiResponse<ServiceDetailOut>> {
  return apiClient.get<ServiceDetailOut>(`/admin/services/${encodeURIComponent(serviceId)}`, {
    accessToken,
    timeoutMs: 25000,
  });
}

export function moderateAdminService(
  accessToken: string,
  serviceId: string,
  payload: { action: AdminServiceModerationAction; reason?: string }
): Promise<ApiResponse<ServiceDetailOut>> {
  return apiClient.post<ServiceDetailOut>(
    `/admin/services/${encodeURIComponent(serviceId)}/moderate`,
    payload,
    { accessToken, timeoutMs: 25000 }
  );
}
