import { env } from "@/config/env";
import { apiClient } from "@/services/api-client";
import type { ApiResponse } from "@/types/api";
import type {
  EligibleReviewBookingOut,
  GeneratedItineraryPayload,
  PaginatedReviewsResponse,
  ReviewModerationHistoryOut,
  ReviewOut,
  SavedItineraryOut,
  TripPlannerRequest,
} from "@/types/phase8";
import type { SmartRecommendationsData } from "@/types/public";

// ---------------------------------------------------------------------------
// Database-Driven Trip Planner & Saved Trip Plans
// ---------------------------------------------------------------------------

export function generateTripItinerary(
  payload: TripPlannerRequest,
  accessToken?: string
): Promise<ApiResponse<GeneratedItineraryPayload>> {
  return apiClient.post<GeneratedItineraryPayload>("/trip-planner/generate", payload, {
    accessToken,
    timeoutMs: 32000,
  });
}

export function saveGeneratedItinerary(
  payload: {
    title: string;
    starting_city: string;
    destination_slug?: string | null;
    destination_name: string;
    start_date?: string | null;
    days_count: number;
    travelers_count: number;
    budget_inr: number;
    interests: string[];
    transport_preference?: string | null;
    accommodation_preference?: string | null;
    itinerary_json: Record<string, unknown>;
    estimated_total_inr: number;
  },
  accessToken: string
): Promise<ApiResponse<SavedItineraryOut>> {
  return apiClient.post<SavedItineraryOut>("/itineraries", payload, {
    accessToken,
    timeoutMs: 20000,
  });
}

export function fetchSavedItineraries(
  accessToken: string
): Promise<ApiResponse<SavedItineraryOut[]>> {
  return apiClient.get<SavedItineraryOut[]>("/itineraries", {
    accessToken,
    timeoutMs: 20000,
  });
}

export function fetchSavedItineraryById(
  itineraryId: string,
  accessToken: string
): Promise<ApiResponse<SavedItineraryOut>> {
  return apiClient.get<SavedItineraryOut>(
    `/itineraries/${encodeURIComponent(itineraryId)}`,
    { accessToken, timeoutMs: 20000 }
  );
}

export function updateSavedItinerary(
  itineraryId: string,
  payload: {
    title?: string;
    start_date?: string | null;
    days_count?: number;
    travelers_count?: number;
    budget_inr?: number;
    itinerary_json?: Record<string, unknown>;
    estimated_total_inr?: number;
  },
  accessToken: string
): Promise<ApiResponse<SavedItineraryOut>> {
  return apiClient.patch<SavedItineraryOut>(
    `/itineraries/${encodeURIComponent(itineraryId)}`,
    payload,
    { accessToken, timeoutMs: 20000 }
  );
}

export function deleteSavedItinerary(
  itineraryId: string,
  accessToken: string
): Promise<ApiResponse<{ deleted: boolean }>> {
  return apiClient.delete<{ deleted: boolean }>(
    `/itineraries/${encodeURIComponent(itineraryId)}`,
    { accessToken, timeoutMs: 15000 }
  );
}

export async function downloadSavedItineraryPdf(
  itineraryId: string,
  accessToken: string,
  filename = `oorunodi-itinerary-${itineraryId.slice(0, 8)}.pdf`
): Promise<void> {
  const baseUrl = env.apiUrl.replace(/\/$/, "");
  const res = await fetch(
    `${baseUrl}/itineraries/${encodeURIComponent(itineraryId)}/pdf`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error("Could not download itinerary PDF right now.");
  }
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objUrl);
}

// ---------------------------------------------------------------------------
// Verified Reviews (Public, Tourist, Business Owner, Admin)
// ---------------------------------------------------------------------------

export function fetchServiceReviews(
  serviceId: string,
  params?: { rating?: number; page?: number; page_size?: number }
): Promise<ApiResponse<PaginatedReviewsResponse>> {
  const q = new URLSearchParams();
  if (params?.rating) q.set("rating", String(params.rating));
  if (params?.page) q.set("page", String(params.page));
  if (params?.page_size) q.set("page_size", String(params.page_size));
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return apiClient.get<PaginatedReviewsResponse>(
    `/reviews/services/${encodeURIComponent(serviceId)}${suffix}`,
    { timeoutMs: 20000 }
  );
}

export function fetchBusinessReviews(
  businessId: string,
  params?: { rating?: number; page?: number; page_size?: number }
): Promise<ApiResponse<PaginatedReviewsResponse>> {
  const q = new URLSearchParams();
  if (params?.rating) q.set("rating", String(params.rating));
  if (params?.page) q.set("page", String(params.page));
  if (params?.page_size) q.set("page_size", String(params.page_size));
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return apiClient.get<PaginatedReviewsResponse>(
    `/reviews/businesses/${encodeURIComponent(businessId)}${suffix}`,
    { timeoutMs: 20000 }
  );
}

export function fetchEligibleReviewBookings(
  accessToken: string
): Promise<ApiResponse<EligibleReviewBookingOut[]>> {
  return apiClient.get<EligibleReviewBookingOut[]>("/reviews/eligible-bookings", {
    accessToken,
    timeoutMs: 20000,
  });
}

export function fetchMyReviews(accessToken: string): Promise<ApiResponse<ReviewOut[]>> {
  return apiClient.get<ReviewOut[]>("/reviews/my", {
    accessToken,
    timeoutMs: 20000,
  });
}

export function createVerifiedReview(
  payload: {
    booking_id: string;
    rating: number;
    title: string;
    comment: string;
    images?: Array<{
      cloudinary_asset_id: string;
      cloudinary_public_id: string;
      secure_url: string;
    }>;
  },
  accessToken: string
): Promise<ApiResponse<ReviewOut>> {
  return apiClient.post<ReviewOut>("/reviews", payload, {
    accessToken,
    timeoutMs: 20000,
  });
}

export function updateVerifiedReview(
  reviewId: string,
  payload: { rating?: number; title?: string; comment?: string },
  accessToken: string
): Promise<ApiResponse<ReviewOut>> {
  return apiClient.patch<ReviewOut>(
    `/reviews/${encodeURIComponent(reviewId)}`,
    payload,
    { accessToken, timeoutMs: 20000 }
  );
}

export function deleteVerifiedReview(
  reviewId: string,
  accessToken: string
): Promise<ApiResponse<{ deleted: boolean }>> {
  return apiClient.delete<{ deleted: boolean }>(
    `/reviews/${encodeURIComponent(reviewId)}`,
    { accessToken, timeoutMs: 15000 }
  );
}

export function fetchOwnerReviews(
  accessToken: string,
  params?: { service_id?: string; rating?: number; page?: number; page_size?: number }
): Promise<ApiResponse<PaginatedReviewsResponse>> {
  const q = new URLSearchParams();
  if (params?.service_id) q.set("service_id", params.service_id);
  if (params?.rating) q.set("rating", String(params.rating));
  if (params?.page) q.set("page", String(params.page));
  if (params?.page_size) q.set("page_size", String(params.page_size));
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return apiClient.get<PaginatedReviewsResponse>(`/businesses/reviews${suffix}`, {
    accessToken,
    timeoutMs: 20000,
  });
}

export function replyToOwnerReview(
  reviewId: string,
  responseText: string,
  accessToken: string
): Promise<ApiResponse<ReviewOut>> {
  return apiClient.post<ReviewOut>(
    `/businesses/reviews/${encodeURIComponent(reviewId)}/response`,
    { response_text: responseText },
    { accessToken, timeoutMs: 20000 }
  );
}

// ---------------------------------------------------------------------------
// Admin Review Moderation & Coordinate Verification
// ---------------------------------------------------------------------------

export function fetchAdminReviews(
  accessToken: string,
  params?: { moderation_status?: string; page?: number; page_size?: number }
): Promise<ApiResponse<PaginatedReviewsResponse>> {
  const q = new URLSearchParams();
  if (params?.moderation_status) q.set("moderation_status", params.moderation_status);
  if (params?.page) q.set("page", String(params.page));
  if (params?.page_size) q.set("page_size", String(params.page_size));
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return apiClient.get<PaginatedReviewsResponse>(`/admin/reviews${suffix}`, {
    accessToken,
    timeoutMs: 20000,
  });
}

export function moderateAdminReview(
  reviewId: string,
  payload: { moderation_status: "published" | "hidden" | "removed"; reason: string },
  accessToken: string
): Promise<ApiResponse<ReviewOut>> {
  return apiClient.post<ReviewOut>(
    `/admin/reviews/${encodeURIComponent(reviewId)}/moderate`,
    payload,
    { accessToken, timeoutMs: 20000 }
  );
}

export function fetchAdminReviewModerationHistory(
  accessToken: string,
  reviewId?: string
): Promise<ApiResponse<ReviewModerationHistoryOut[]>> {
  const suffix = reviewId ? `?review_id=${encodeURIComponent(reviewId)}` : "";
  return apiClient.get<ReviewModerationHistoryOut[]>(
    `/admin/reviews/moderation-history${suffix}`,
    { accessToken, timeoutMs: 20000 }
  );
}

export function verifyDestinationCoordinates(
  destinationId: string,
  payload: { latitude?: number | null; longitude?: number | null; location_verified: boolean },
  accessToken: string
): Promise<ApiResponse<Record<string, unknown>>> {
  return apiClient.patch<Record<string, unknown>>(
    `/admin/catalog/destinations/${encodeURIComponent(destinationId)}/coordinates`,
    payload,
    { accessToken, timeoutMs: 20000 }
  );
}

export function verifyBusinessCoordinates(
  businessId: string,
  payload: { latitude?: number | null; longitude?: number | null; location_verified: boolean },
  accessToken: string
): Promise<ApiResponse<Record<string, unknown>>> {
  return apiClient.patch<Record<string, unknown>>(
    `/admin/businesses/${encodeURIComponent(businessId)}/location-verification`,
    payload,
    { accessToken, timeoutMs: 20000 }
  );
}

// ---------------------------------------------------------------------------
// Smart Recommendations
// ---------------------------------------------------------------------------

export function fetchSmartRecommendations(
  params?: {
    district_slug?: string;
    category_slug?: string;
    exclude_service_slug?: string;
    latitude?: number;
    longitude?: number;
  },
  accessToken?: string
): Promise<ApiResponse<SmartRecommendationsData>> {
  const q = new URLSearchParams();
  if (params?.district_slug) q.set("district_slug", params.district_slug);
  if (params?.category_slug) q.set("category_slug", params.category_slug);
  if (params?.exclude_service_slug) q.set("exclude_service_slug", params.exclude_service_slug);
  if (params?.latitude !== undefined) q.set("latitude", String(params.latitude));
  if (params?.longitude !== undefined) q.set("longitude", String(params.longitude));
  const suffix = q.toString() ? `?${q.toString()}` : "";
  return apiClient.get<SmartRecommendationsData>(`/public/recommendations${suffix}`, {
    accessToken,
    timeoutMs: 20000,
  });
}
