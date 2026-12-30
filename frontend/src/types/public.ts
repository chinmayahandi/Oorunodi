export interface PaginationMeta {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

export interface PaginatedData<T> {
  items: T[];
  pagination: PaginationMeta;
}

export interface PublicStateItem {
  id: string;
  code: string;
  name: string;
  name_kn: string | null;
  country: string;
}

export interface PublicDistrictSummary {
  id: string;
  code: string;
  slug: string;
  name: string;
  name_kn: string | null;
  region: string | null;
  overview: string | null;
  overview_kn: string | null;
  tourism_types: string[];
  cover_image_url: string | null;
  image_attribution: string | null;
  latitude: number | null;
  longitude: number | null;
  is_featured: boolean;
  destination_count: number;
  business_count: number;
}

export interface PublicTalukItem {
  id: string;
  district_id: string;
  name: string;
  name_kn: string | null;
}

export interface PublicDestinationSummary {
  id: string;
  slug: string;
  name: string;
  name_kn: string | null;
  district_id: string;
  district_name: string | null;
  district_slug: string | null;
  locality: string | null;
  description: string;
  description_kn: string | null;
  tourism_types: string[];
  best_time_to_visit: string | null;
  best_time_to_visit_kn: string | null;
  latitude: number | null;
  longitude: number | null;
  primary_image_url: string | null;
  primary_image_alt: string | null;
  is_featured: boolean;
}

export interface PublicImageItem {
  id: string;
  secure_url: string;
  alt_text: string | null;
  alt_text_kn: string | null;
  attribution: string | null;
  is_primary: boolean;
}

export interface PublicBusinessSummary {
  id: string;
  registration_ref: string;
  slug: string;
  business_name: string;
  description: string | null;
  district_name: string | null;
  district_slug: string | null;
  locality: string | null;
  verification_status: "approved";
  cover_image_url: string | null;
  profile_image_url: string | null;
  categories: string[];
  average_rating: number | null;
  review_count: number;
}

export interface PublicAttractionSummary {
  id: string;
  destination_id: string;
  destination_name: string | null;
  destination_slug: string | null;
  district_id: string;
  district_name: string | null;
  district_slug: string | null;
  slug: string;
  name: string;
  summary: string | null;
  attraction_type: string;
  visiting_hours: string | null;
  entry_fees: string | null;
  estimated_visit_minutes: number;
  latitude: number | null;
  longitude: number | null;
  image_url: string | null;
  is_featured: boolean;
}

export interface PublicNearbyServiceItem {
  service: PublicServiceSummary;
  match_reason: string;
  distance_km: number | null;
  is_available_for_dates: boolean;
  remaining_capacity: number | null;
  quoted_price_paise: number | null;
}

export interface PublicDestinationDetail extends PublicDestinationSummary {
  historical_info: string | null;
  historical_info_kn: string | null;
  cultural_info: string | null;
  cultural_info_kn: string | null;
  main_attractions: string[];
  attractions: PublicAttractionSummary[];
  visiting_hours: string | null;
  entry_fees: string | null;
  accessibility_info: string | null;
  visitor_guidelines: string[];
  source_references: string[];
  images: PublicImageItem[];
  nearby_destinations: PublicDestinationSummary[];
  nearby_businesses: PublicBusinessSummary[];
  nearby_service_items?: PublicNearbyServiceItem[];
  nearby_services_by_category?: Record<string, PublicNearbyServiceItem[]>;
}

export interface PublicAttractionDetail extends PublicAttractionSummary {
  description: string | null;
  accessibility_info: string | null;
  visitor_tips: string[];
  nearby_attractions: PublicAttractionSummary[];
  nearby_destinations: PublicDestinationSummary[];
  nearby_service_items: PublicNearbyServiceItem[];
  nearby_services_by_category: Record<string, PublicNearbyServiceItem[]>;
}

export interface PublicCategoryItem {
  id: string;
  slug: string;
  name: string;
  name_kn: string;
  description: string;
  icon_name: string;
  display_order: number;
  published_service_count: number;
}

export interface PublicServiceSummary {
  id: string;
  slug: string;
  title: string;
  title_kn: string | null;
  summary: string | null;
  category_slug: string;
  category_name: string | null;
  business_id: string;
  business_name: string | null;
  business_slug: string | null;
  business_verified: boolean;
  district_name: string | null;
  district_slug: string | null;
  locality: string | null;
  primary_image_url: string | null;
  starting_price_paise: number | null;
  discounted_price_paise?: number | null;
  discount_percent?: number;
  pricing_unit: string | null;
  availability_summary?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  average_rating?: number | null;
  review_count?: number;
  category_details: Record<string, unknown>;
}

export interface PublicServicePricingItem {
  id: string;
  pricing_label: string;
  unit_type: string;
  currency: string;
  base_amount_paise: number;
  discounted_amount_paise?: number | null;
  discount_percent?: number;
  min_participants?: number;
  max_participants?: number | null;
  tax_rate_bps: number;
}

export interface PublicSeasonalPricingItem {
  id: string;
  season_name: string;
  start_date: string;
  end_date: string;
  price_paise: number;
  discounted_amount_paise?: number | null;
  discount_percent: number;
  priority: number;
}

export interface PublicServiceAvailabilitySummary {
  availability_mode: string;
  timezone: string;
  available_weekdays: number[];
  operating_start_time?: string | null;
  operating_end_time?: string | null;
  time_slots: Array<{
    slot_label: string;
    start_time: string;
    end_time: string;
    capacity: number;
  }>;
  default_capacity: number;
  is_temporarily_unavailable: boolean;
  unavailability_reason?: string | null;
  blocked_dates: string[];
  date_overrides: Array<{
    available_date: string;
    total_capacity: number;
    is_blocked: boolean;
    start_time?: string | null;
    end_time?: string | null;
    notes?: string | null;
  }>;
}

export interface PublicReviewItem {
  id: string;
  rating: number;
  title: string | null;
  comment: string | null;
  reviewer_name?: string | null;
  booking_ref?: string | null;
  is_sandbox_booking?: boolean;
  images?: PublicImageItem[];
  business_response?: string | null;
  business_responded_at?: string | null;
  created_at: string;
}

export interface PublicServiceDetail extends PublicServiceSummary {
  description: string | null;
  location_label?: string | null;
  business_phone?: string | null;
  business_email?: string | null;
  operating_hours_label?: string | null;
  cancellation_policy_summary?: string | null;
  booking_window_days?: number;
  included_items?: string[];
  excluded_items?: string[];
  images: PublicImageItem[];
  pricing: PublicServicePricingItem[];
  seasonal_pricing?: PublicSeasonalPricingItem[];
  availability?: PublicServiceAvailabilitySummary | null;
  amenities: Array<{
    amenity_key: string;
    amenity_label: string;
    amenity_label_kn?: string | null;
  }>;
  reviews: PublicReviewItem[];
  related_services: PublicServiceSummary[];
  nearby_destinations: PublicDestinationSummary[];
}

export interface PublicBusinessDetail extends PublicBusinessSummary {
  ownership_type?: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  website_url?: string | null;
  latitude: number | null;
  longitude: number | null;
  gallery_images?: PublicImageItem[];
  approved_category_details?: Array<{
    category_slug: string;
    details: Record<string, unknown>;
  }>;
  services: PublicServiceSummary[];
  reviews: PublicReviewItem[];
}

export interface PublicCultureItem {
  id: string;
  slug: string;
  title: string;
  title_kn: string | null;
  category: string;
  region: string;
  district_name: string | null;
  district_slug: string | null;
  summary: string;
  summary_kn: string | null;
  content: string;
  content_kn: string | null;
  image_url: string | null;
  image_attribution: string | null;
  source_reference: string | null;
  is_featured: boolean;
}

export interface PublicEventItem {
  id: string;
  slug: string;
  title: string;
  title_kn: string | null;
  event_type: string;
  description: string;
  description_kn: string | null;
  district_name: string | null;
  district_slug: string | null;
  venue: string;
  start_date: string | null;
  end_date: string | null;
  dates_confirmed: boolean;
  date_note: string | null;
  image_url: string | null;
  image_attribution: string | null;
  source_reference: string | null;
  is_featured: boolean;
}

export interface PublicDistrictDetail extends PublicDistrictSummary {
  historical_background: string | null;
  geographical_info: string | null;
  culture_summary: string | null;
  traditional_food: string | null;
  local_handicrafts: string | null;
  source_reference: string | null;
  taluks: PublicTalukItem[];
  destinations: PublicDestinationSummary[];
  attractions?: PublicAttractionSummary[];
  businesses: PublicBusinessSummary[];
  culture_highlights: PublicCultureItem[];
  events: PublicEventItem[];
  available_categories: PublicCategoryItem[];
}

export interface PublicCategoryDetail {
  category: PublicCategoryItem;
  services: PaginatedData<PublicServiceSummary>;
}

export interface PublicSearchResultItem {
  entity_type: "district" | "destination" | "attraction" | "service" | "business" | "culture" | "event";
  id: string;
  slug: string;
  title: string;
  title_kn: string | null;
  subtitle: string | null;
  district_name: string | null;
  category: string | null;
  image_url: string | null;
  href: string;
}

export interface PublicSearchSuggestion {
  entity_type: "district" | "destination" | "attraction" | "service" | "business" | "culture" | "event";
  label: string;
  label_kn: string | null;
  href: string;
  subtitle: string | null;
}

export interface PublicMapMarker {
  marker_type: "destination" | "attraction" | "business" | "service";
  id: string;
  slug: string;
  title: string;
  title_kn: string | null;
  district_name: string | null;
  district_slug: string | null;
  category: string | null;
  latitude: number;
  longitude: number;
  starting_price_paise?: number | null;
  average_rating?: number | null;
  review_count?: number;
  location_verified?: boolean;
  href: string;
}

export interface SmartRecommendationsData {
  recommended_for_you: PublicServiceSummary[];
  explore_nearby: PublicServiceSummary[];
  similar_experiences: PublicServiceSummary[];
  popular_destinations: PublicDestinationSummary[];
  based_on: string[];
}

export interface PublicHomeData {
  categories: PublicCategoryItem[];
  featured_districts: PublicDistrictSummary[];
  featured_destinations: PublicDestinationSummary[];
  featured_businesses: PublicBusinessSummary[];
  featured_culture: PublicCultureItem[];
  featured_events: PublicEventItem[];
}

export interface ContactInquiryPayload {
  sender_name: string;
  sender_email: string;
  subject: string;
  message: string;
  website?: string;
}

export interface ContactInquiryResult {
  inquiry_ref: string;
  status: "received";
  message: string;
}
