export interface TripPlannerRequest {
  starting_city: string;
  district_slugs: string[];
  destination_slug?: string | null;
  destination_name: string;
  start_date?: string | null;
  end_date?: string | null;
  days_count: number;
  travelers_count: number;
  budget_inr?: number | null;
  interests: string[];
  transport_preference: string;
  accommodation_preference: string;
}

export interface ItineraryStopItem {
  stop_id: string;
  entity_type: "attraction" | "destination" | string;
  slug: string;
  name: string;
  district_name: string | null;
  destination_name: string | null;
  time_window_label: string;
  visiting_hours: string | null;
  hours_verified: boolean;
  entry_fees: string | null;
  estimated_visit_minutes: number;
  distance_from_prev_km: number | null;
  estimated_travel_minutes: number | null;
  latitude: number | null;
  longitude: number | null;
  summary: string | null;
  href: string;
}

export interface ItineraryDayPlan {
  day_number: number;
  date: string | null;
  title: string;
  summary: string;
  places: string[];
  stops: ItineraryStopItem[];
  suggested_stays: string[];
  suggested_food: string[];
  suggested_guides_or_activities: string[];
  estimated_day_cost_inr: number;
  notes: string | null;
}

export interface PlannedServiceRecommendation {
  entity_type: string;
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  district_name: string | null;
  category_slug: string;
  category_name: string | null;
  starting_price_paise: number | null;
  average_rating: number | null;
  review_count: number;
  image_url: string | null;
  href: string;
  match_reason: string;
  distance_km: number | null;
  is_available_for_dates: boolean;
  remaining_capacity: number | null;
}

export interface GeneratedItineraryPayload {
  title: string;
  starting_city: string;
  destination_name: string;
  start_date: string | null;
  end_date: string | null;
  days_count: number;
  travelers_count: number;
  budget_inr: number;
  estimated_total_inr: number;
  transport_summary: string;
  accommodation_summary: string;
  days: ItineraryDayPlan[];
  recommended_services: PlannedServiceRecommendation[];
  recommended_by_category: Record<string, PlannedServiceRecommendation[]>;
  available_attractions_pool: ItineraryStopItem[];
  packing_tips: string[];
  missing_data_notes: string[];
  disclaimer: string;
}

export interface SavedItineraryOut {
  id: string;
  user_id: string;
  title: string;
  starting_city: string;
  destination_slug: string | null;
  destination_name: string;
  start_date: string | null;
  days_count: number;
  travelers_count: number;
  budget_inr: number;
  interests: string[];
  transport_preference: string | null;
  accommodation_preference: string | null;
  itinerary_json: Partial<GeneratedItineraryPayload>;
  estimated_total_inr: number;
  ai_model?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RatingSummaryOut {
  average_rating: number;
  total_reviews: number;
  distribution: Record<string, number>;
}

export interface ReviewImageItem {
  id: string;
  secure_url: string;
  sort_order: number;
}

export interface ReviewOut {
  id: string;
  booking_id: string;
  booking_ref: string | null;
  tourist_user_id: string;
  reviewer_name: string | null;
  business_id: string;
  business_name: string | null;
  service_id: string;
  service_title: string | null;
  service_slug: string | null;
  rating: number;
  title: string | null;
  comment: string | null;
  is_published: boolean;
  is_sandbox_booking: boolean;
  moderation_status: string;
  moderation_reason: string | null;
  images: ReviewImageItem[];
  business_response: string | null;
  business_responded_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaginatedReviewsResponse {
  summary: RatingSummaryOut;
  items: ReviewOut[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface EligibleReviewBookingOut {
  booking_id: string;
  booking_ref: string;
  service_id: string;
  service_title: string;
  business_id: string;
  business_name: string;
  service_start_date: string | null;
  is_test_mode: boolean;
  already_reviewed: boolean;
}

export interface ReviewModerationHistoryOut {
  id: string;
  review_id: string;
  actor_user_id: string;
  action: string;
  previous_status: string | null;
  new_status: string;
  reason: string;
  created_at: string;
}
