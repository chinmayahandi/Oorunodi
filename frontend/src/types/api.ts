export interface ApiResponseMeta {
  request_id: string;
  timestamp: string;
  version: string;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  meta: ApiResponseMeta;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorDetail;
  meta: ApiResponseMeta;
}

export type IntegrationConnectionState = "not_configured" | "connected" | "unreachable";

export interface HealthStatus {
  status: "healthy" | "degraded";
  service: string;
  version: string;
  environment: string;
  uptime_seconds: number;
  checked_at: string;
  integrations_configured: {
    supabase: boolean;
    cloudinary: boolean;
    resend?: boolean;
    cashfree?: boolean;
    razorpay: boolean;
  };
  integration_statuses?: {
    supabase?: IntegrationConnectionState;
    cloudinary?: IntegrationConnectionState;
  };
}

export interface RootApiInfo {
  name: string;
  title: string;
  version: string;
  environment: string;
  region_scope: string;
  api_v1_prefix: string;
  docs_url: string | null;
  health_url: string;
}

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  preferred_language: "en" | "kn";
  account_status: string;
  roles: string[];
  created_at?: string | null;
  updated_at?: string | null;
}

export interface AuthSessionSummary {
  user_id: string;
  email: string;
  roles: string[];
  account_status: string;
  aal: string;
  has_mfa: boolean;
  preferred_language: "en" | "kn";
}

export interface TouristProfile {
  user_id: string;
  home_city: string | null;
  home_state: string | null;
  travel_interests: string[];
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  accessibility_notes: string | null;
  updated_at?: string | null;
}

export type ApplicationStatusType =
  | "draft"
  | "submitted"
  | "under_review"
  | "correction_required"
  | "approved"
  | "rejected"
  | "suspended";

export type OwnershipType =
  | "sole_proprietorship"
  | "partnership"
  | "llp"
  | "private_limited"
  | "cooperative"
  | "trust_ngo"
  | "individual_operator";

export interface CategoryDocumentRequirement {
  id?: string | null;
  category_id?: string | null;
  category_slug: string;
  requirement_key: string;
  document_type:
    | "registration"
    | "identity"
    | "licence"
    | "tax_registration"
    | "permit"
    | "safety_certificate"
    | "other";
  label: string;
  description: string;
  is_required: boolean;
  display_order: number;
}

export interface CategoryFormConfig {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon_name: string;
  display_order: number;
  document_requirements: CategoryDocumentRequirement[];
}

export interface BusinessCategoryRecord {
  id?: string | null;
  category_id: string;
  category_slug: string;
  category_name: string;
  is_primary: boolean;
  verification_status: ApplicationStatusType;
  decision_reason?: string | null;
  reviewed_at?: string | null;
  details: Record<string, unknown>;
}

export interface BusinessImageRecord {
  id: string;
  image_role: "profile" | "cover" | "gallery";
  secure_url: string;
  alt_text?: string | null;
  sort_order: number;
  created_at?: string | null;
}

export interface BusinessDocumentRecord {
  id: string;
  business_id: string;
  media_asset_id?: string | null;
  category_id?: string | null;
  document_type: string;
  document_label?: string | null;
  resource_type: "image" | "raw";
  delivery_type: "authenticated" | "private";
  filename: string;
  mime_type?: string | null;
  bytes_size?: number | null;
  version_number: number;
  verification_status: "pending" | "approved" | "rejected";
  rejection_reason?: string | null;
  verified_at?: string | null;
  uploaded_at?: string | null;
}

export interface BusinessVerificationHistoryRecord {
  id: string;
  previous_status: string;
  new_status: string;
  previous_app_status?: string | null;
  new_app_status?: string | null;
  decision_action?: string | null;
  application_version?: number | null;
  category_id?: string | null;
  document_id?: string | null;
  reviewed_by: string;
  reviewer_name?: string | null;
  review_notes?: string | null;
  rejection_reason?: string | null;
  reviewed_at: string;
}

export interface BusinessApplicationVersionRecord {
  id: string;
  version_number: number;
  application_status: ApplicationStatusType;
  submission_notes?: string | null;
  snapshot_data: Record<string, unknown>;
  created_at: string;
}

export interface OwnerNotificationRecord {
  id: string;
  notification_type: string;
  title: string;
  body: string;
  is_read: boolean;
  read_at?: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface BusinessSummary {
  id: string;
  registration_ref: string;
  slug?: string;
  business_name: string;
  ownership_type?: string | null;
  district_id?: string | null;
  district_name?: string | null;
  locality?: string | null;
  contact_phone?: string | null;
  verification_status: "draft" | "pending" | "approved" | "rejected" | "suspended";
  application_status: ApplicationStatusType;
  publication_status: "draft" | "published" | "unpublished" | "archived";
  onboarding_completed: boolean;
  current_version?: number;
  last_decision_reason?: string | null;
  registered_at?: string | null;
  submitted_at?: string | null;
  approved_at?: string | null;
  categories?: BusinessCategoryRecord[];
}

export interface BusinessOwnerDetail {
  id: string;
  registration_ref: string;
  slug: string;
  owner_user_id: string;
  business_name: string;
  ownership_type?: OwnershipType | null;
  description?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  alternate_phone?: string | null;
  website_url?: string | null;
  verification_status: "draft" | "pending" | "approved" | "rejected" | "suspended";
  application_status: ApplicationStatusType;
  publication_status: "draft" | "published" | "unpublished" | "archived";
  onboarding_completed: boolean;
  current_version: number;
  last_decision_reason?: string | null;
  registered_at?: string | null;
  submitted_at?: string | null;
  under_review_at?: string | null;
  approved_at?: string | null;
  suspended_at?: string | null;
  location: {
    address_line_1?: string;
    address_line_2?: string;
    locality?: string;
    district_id?: string | null;
    district_name?: string | null;
    taluk_id?: string | null;
    taluk_name?: string | null;
    postal_code?: string;
    latitude?: number | null;
    longitude?: number | null;
  };
  categories: BusinessCategoryRecord[];
  images: BusinessImageRecord[];
  documents: BusinessDocumentRecord[];
  document_requirements: CategoryDocumentRequirement[];
  verification_history: BusinessVerificationHistoryRecord[];
  versions: BusinessApplicationVersionRecord[];
}

export interface BusinessOnboardingStatus {
  user_id: string;
  account_status: string;
  onboarding_required: boolean;
  onboarding_stage:
    | "business_profile_required"
    | "verification_pending"
    | "approved_active"
    | "action_required";
  total_owned_businesses: number;
  approved_businesses: number;
  draft_businesses?: number;
  submitted_businesses?: number;
  correction_required_businesses?: number;
  suspended_businesses?: number;
  unread_notifications?: number;
  businesses: BusinessSummary[];
  next_phase_notice: string;
}

export interface AdminBusinessApplicationListItem {
  id: string;
  registration_ref: string;
  slug: string;
  business_name: string;
  owner_user_id: string;
  owner_name?: string | null;
  owner_email?: string | null;
  district_name?: string | null;
  locality?: string | null;
  verification_status: string;
  application_status: ApplicationStatusType;
  publication_status: string;
  current_version: number;
  category_names: string[];
  document_count: number;
  pending_document_count: number;
  submitted_at?: string | null;
  registered_at?: string | null;
  last_decision_reason?: string | null;
}

export interface AdminBusinessListResponse {
  items: AdminBusinessApplicationListItem[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
  status_counts: Record<string, number>;
}

export interface AdminNoteRecord {
  id: string;
  author_admin_id: string;
  author_name?: string | null;
  note: string;
  created_at: string;
}

export interface AdminBusinessDetail extends BusinessOwnerDetail {
  owner_name?: string | null;
  owner_email?: string | null;
  owner_phone?: string | null;
  admin_notes: AdminNoteRecord[];
}

export interface AdminAccessSummary {
  user_id: string;
  email: string;
  full_name: string;
  roles: string[];
  aal: string;
  mfa_verified: boolean;
  access_granted: boolean;
}

export interface MediaAsset {
  id: string;
  owner_user_id: string;
  business_id: string | null;
  asset_scope: string;
  cloudinary_asset_id: string;
  cloudinary_public_id: string;
  resource_type: "image" | "raw";
  delivery_type: "upload" | "authenticated" | "private";
  format: string | null;
  bytes_size: number;
  width: number | null;
  height: number | null;
  original_filename: string;
  folder_path: string;
  secure_url: string | null;
  is_private_document: boolean;
  created_at?: string | null;
}

export type ServicePublicationStatus = "draft" | "published" | "unpublished" | "archived";
export type ServiceStatusAction = "publish" | "unpublish" | "archive" | "restore_draft";
export type AdminServiceModerationAction = "unpublish" | "restore" | "archive";
export type AvailabilityMode =
  | "room_inventory"
  | "date_time_slots"
  | "scheduled_sessions"
  | "operating_hours"
  | "vehicle_inventory"
  | "product_stock"
  | "rural_sessions";

export type PricingUnitType =
  | "per_night"
  | "per_person"
  | "per_group"
  | "per_day"
  | "per_trip"
  | "per_item"
  | "per_hour"
  | "per_km"
  | "per_meal"
  | "per_session";

export interface ServiceImageOut {
  id: string;
  image_role: "cover" | "gallery";
  secure_url: string;
  alt_text?: string | null;
  is_primary: boolean;
  sort_order: number;
}

export interface ServicePricingOut {
  id: string;
  pricing_label: string;
  unit_type: PricingUnitType;
  currency: string;
  base_amount_paise: number;
  discounted_amount_paise?: number | null;
  discount_percent: number;
  min_participants: number;
  max_participants?: number | null;
  tax_rate_bps: number;
  is_active: boolean;
}

export interface SeasonalPricingOut {
  id: string;
  season_name: string;
  start_date: string;
  end_date: string;
  price_paise: number;
  discounted_amount_paise?: number | null;
  discount_percent: number;
  priority: number;
  is_active: boolean;
}

export interface AvailabilitySlotItem {
  slot_label: string;
  start_time: string;
  end_time: string;
  capacity: number;
}

export interface ServiceAvailabilityScheduleOut {
  availability_mode: AvailabilityMode;
  timezone: "Asia/Kolkata";
  available_weekdays: number[];
  operating_start_time?: string | null;
  operating_end_time?: string | null;
  time_slots: AvailabilitySlotItem[];
  default_capacity: number;
  is_temporarily_unavailable: boolean;
  unavailability_reason?: string | null;
}

export interface ServiceAvailabilityDateOut {
  id?: string;
  available_date: string;
  total_capacity: number;
  reserved_capacity?: number;
  is_blocked: boolean;
  start_time?: string | null;
  end_time?: string | null;
  notes?: string | null;
}

export interface ServiceModerationLogOut {
  id: string;
  action: string;
  previous_status: string;
  new_status: string;
  reason?: string | null;
  moderator_name?: string | null;
  created_at: string;
}

export interface EligibleBusinessCategoryContext {
  business_id: string;
  business_name: string;
  registration_ref: string;
  district_id?: string | null;
  district_name?: string | null;
  locality?: string | null;
  approved_categories: Array<{
    category_id: string;
    category_slug: string;
    category_name: string;
  }>;
}

export interface ServiceListItem {
  id: string;
  business_id: string;
  business_name?: string | null;
  business_slug?: string | null;
  business_verification_status?: string | null;
  business_publication_status?: string | null;
  category_id: string;
  category_slug: string;
  category_name?: string | null;
  category_verification_status?: string | null;
  title: string;
  slug: string;
  summary?: string | null;
  district_name?: string | null;
  locality?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  publication_status: ServicePublicationStatus;
  is_active: boolean;
  primary_image_url?: string | null;
  starting_price_paise?: number | null;
  discounted_price_paise?: number | null;
  discount_percent: number;
  pricing_unit?: string | null;
  availability_summary?: string | null;
  is_temporarily_unavailable: boolean;
  moderation_reason?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ServiceDetailOut extends ServiceListItem {
  description?: string | null;
  district_id?: string | null;
  location_label?: string | null;
  included_items: string[];
  excluded_items: string[];
  category_details: Record<string, unknown>;
  images: ServiceImageOut[];
  pricing: ServicePricingOut[];
  seasonal_pricing: SeasonalPricingOut[];
  availability_schedule?: ServiceAvailabilityScheduleOut | null;
  date_overrides: ServiceAvailabilityDateOut[];
  moderation_logs: ServiceModerationLogOut[];
  published_at?: string | null;
  archived_at?: string | null;
  moderated_at?: string | null;
}

export interface PaginatedServiceListResponse {
  items: ServiceListItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  status_counts: Record<string, number>;
}

// Phase 6: Role-Based Dashboards

export interface AdminCategoryServiceBreakdown {
  category_slug: string;
  category_name: string;
  total_services: number;
  published_services: number;
  draft_services: number;
  unpublished_services: number;
}

export interface AdminActivityItem {
  id: string;
  actor_user_id?: string | null;
  actor_name?: string | null;
  actor_email?: string | null;
  actor_role?: string | null;
  event_type: string;
  resource_type: string;
  resource_id?: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AdminOverviewResponse {
  total_tourists: number;
  total_business_owners: number;
  total_businesses: number;
  approved_businesses: number;
  pending_verification_applications: number;
  correction_required_applications: number;
  suspended_businesses: number;
  rejected_businesses: number;
  draft_businesses: number;
  total_services: number;
  published_services: number;
  draft_services: number;
  unpublished_services: number;
  total_destinations: number;
  published_destinations: number;
  services_by_category: AdminCategoryServiceBreakdown[];
  recent_activities: AdminActivityItem[];
}

export interface AdminTouristListItem {
  user_id: string;
  full_name: string;
  email: string;
  phone?: string | null;
  avatar_url?: string | null;
  account_status: string;
  home_city?: string | null;
  home_state?: string | null;
  travel_interests: string[];
  created_at?: string | null;
  updated_at?: string | null;
}

export interface PaginatedAdminTouristResponse {
  items: AdminTouristListItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  status_counts: Record<string, number>;
}

export interface AdminDestinationItem {
  id: string;
  slug: string;
  name: string;
  district_id: string;
  district_name?: string | null;
  locality?: string | null;
  description: string;
  historical_info?: string | null;
  cultural_info?: string | null;
  best_time_to_visit?: string | null;
  tourism_types: string[];
  latitude?: number | null;
  longitude?: number | null;
  publication_status: "draft" | "published" | "archived";
  is_featured: boolean;
  primary_image_url?: string | null;
  image_count: number;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface PaginatedAdminDestinationResponse {
  items: AdminDestinationItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface AdminAttractionItem {
  id: string;
  slug: string;
  destination_id: string;
  destination_name?: string | null;
  district_id: string;
  district_name?: string | null;
  name: string;
  attraction_type: string;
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
  publication_status: "draft" | "published" | "archived";
  is_featured: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface PaginatedAdminAttractionResponse {
  items: AdminAttractionItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface AdminCategoryItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon_name: string;
  display_order: number;
  is_active: boolean;
  business_count: number;
  published_service_count: number;
  total_service_count: number;
}

export type AdminReportType =
  | "tourist_registrations"
  | "business_registrations"
  | "verification_status"
  | "services_by_category"
  | "businesses_by_district"
  | "service_publication_status";

export interface AdminReportResponse {
  report_type: AdminReportType;
  title: string;
  generated_at: string;
  start_date?: string | null;
  end_date?: string | null;
  columns: string[];
  rows: Record<string, unknown>[];
  total_records: number;
  summary: Record<string, unknown>;
}

export interface PaginatedAdminAuditLogResponse {
  items: AdminActivityItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  available_event_types: string[];
  available_resource_types: string[];
}

export interface BusinessServiceAttentionItem {
  id: string;
  business_id: string;
  business_name: string;
  title: string;
  category_slug: string;
  publication_status: string;
  attention_reason: string;
  updated_at?: string | null;
}

export interface BusinessDashboardOverviewResponse {
  registered_businesses: number;
  approved_businesses: number;
  pending_applications: number;
  correction_required_businesses: number;
  draft_businesses: number;
  suspended_businesses: number;
  total_services: number;
  published_services: number;
  draft_services: number;
  unpublished_services: number;
  archived_services: number;
  unread_notifications: number;
  businesses: BusinessSummary[];
  services_requiring_attention: BusinessServiceAttentionItem[];
  recent_notifications: OwnerNotificationRecord[];
}

export interface SavedDestinationItem {
  saved_id: string;
  destination_id: string;
  slug: string;
  name: string;
  district_name?: string | null;
  locality?: string | null;
  best_time_to_visit?: string | null;
  tourism_types: string[];
  primary_image_url?: string | null;
  is_available: boolean;
  unavailable_reason?: string | null;
  saved_at: string;
}

export interface SavedServiceItem {
  saved_id: string;
  service_id: string;
  slug: string;
  title: string;
  category_slug: string;
  category_name?: string | null;
  business_name?: string | null;
  district_name?: string | null;
  primary_image_url?: string | null;
  starting_price_paise?: number | null;
  discounted_price_paise?: number | null;
  pricing_unit?: string | null;
  is_available: boolean;
  unavailable_reason?: string | null;
  saved_at: string;
}

export interface SavedCollectionsResponse {
  destinations: SavedDestinationItem[];
  services: SavedServiceItem[];
}

export interface SavedIdsResponse {
  destination_ids: string[];
  service_ids: string[];
}

export interface TouristActivityEntry {
  id: string;
  activity_type: string;
  title: string;
  detail: string;
  href?: string | null;
  timestamp: string;
}

export interface ProfileCompletionSummary {
  percentage: number;
  completed_fields: number;
  total_fields: number;
  missing_fields: string[];
}

export interface TouristDashboardOverviewResponse {
  profile_completion: ProfileCompletionSummary;
  saved_destinations_count: number;
  saved_services_count: number;
  unread_notifications: number;
  saved_destinations: SavedDestinationItem[];
  saved_services: SavedServiceItem[];
  recent_notifications: OwnerNotificationRecord[];
  recent_activity: TouristActivityEntry[];
}

// Phase 7: Bookings, Cashfree Sandbox, Commission, Settlements & QR Verification

export interface BookingQuoteResponse {
  service_id: string;
  business_id: string;
  category_slug: string;
  pricing_id: string;
  pricing_label: string;
  unit_type: string;
  is_available: boolean;
  availability_message: string;
  remaining_capacity: number;
  nights_or_units: number;
  quantity: number;
  guest_count: number;
  unit_amount_paise: number;
  subtotal_paise: number;
  discount_paise: number;
  tax_paise: number;
  total_paise: number;
  platform_commission_bps: number;
  platform_commission_paise: number;
  business_earnings_paise: number;
  commission_source: "global" | "category" | "business";
  nightly_breakdown?: Array<{
    date: string;
    unit_price_paise: number;
    rooms_count: number;
    line_total_paise: number;
    season_name?: string | null;
  }>;
  cancellation_policy: Record<string, unknown>;
  is_test_mode: boolean;
}

export interface BookingStatusHistoryOut {
  id: string;
  from_status?: string | null;
  to_status: string;
  changed_by?: string | null;
  reason?: string | null;
  created_at: string;
}

export interface BookingPaymentSummaryOut {
  id: string;
  provider: string;
  provider_order_id?: string | null;
  provider_payment_id?: string | null;
  amount_paise: number;
  currency: string;
  status: string;
  payment_method?: string | null;
  failure_reason?: string | null;
  paid_at?: string | null;
  verified_at?: string | null;
  is_test_mode: boolean;
  created_at: string;
}

export interface BookingTicketOut {
  id: string;
  ticket_code: string;
  verification_token?: string | null;
  status: string;
  issued_at: string;
  used_at?: string | null;
  verification_mode?: string | null;
  qr_svg?: string | null;
  is_test_mode: boolean;
}

export interface BookingRefundOut {
  id: string;
  payment_id: string;
  booking_id: string;
  provider_refund_id?: string | null;
  amount_paise: number;
  currency: string;
  status: string;
  reason?: string | null;
  processed_at?: string | null;
  is_test_mode: boolean;
  created_at: string;
}

export interface BookingDetailOut {
  id: string;
  booking_ref: string;
  tourist_user_id: string;
  tourist_name?: string | null;
  tourist_email?: string | null;
  tourist_phone?: string | null;
  business_id: string;
  business_name?: string | null;
  service_id: string;
  service_title?: string | null;
  service_slug?: string | null;
  service_image_url?: string | null;
  destination_label?: string | null;
  category_slug?: string | null;
  confirmation_email_sent?: boolean;
  status: string;
  currency: string;
  quantity: number;
  guest_count: number;
  service_start_date?: string | null;
  service_end_date?: string | null;
  service_time_slot?: string | null;
  category_payload: Record<string, unknown>;
  subtotal_paise: number;
  discount_paise: number;
  tax_paise: number;
  gateway_fee_paise: number;
  total_paise: number;
  platform_commission_bps: number;
  platform_commission_paise: number;
  business_earnings_paise: number;
  commission_source: string;
  payment_status_snapshot: string;
  refund_status_snapshot: string;
  settlement_status_snapshot: string;
  cancellation_policy_snapshot: Record<string, unknown>;
  rejection_reason?: string | null;
  cancellation_reason?: string | null;
  payment_expires_at?: string | null;
  approved_at?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  cancelled_at?: string | null;
  expired_at?: string | null;
  is_test_mode: boolean;
  created_at: string;
  updated_at: string;
  payments: BookingPaymentSummaryOut[];
  refunds: BookingRefundOut[];
  ticket?: BookingTicketOut | null;
  history: BookingStatusHistoryOut[];
}

export interface PaginatedBookingListResponse {
  items: BookingDetailOut[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  status_counts: Record<string, number>;
}

export interface CashfreeOrderCreateResponse {
  booking_id: string;
  booking_ref: string;
  payment_id: string;
  provider: "cashfree";
  payment_mode: string;
  order_id: string;
  payment_session_id: string;
  amount_paise: number;
  currency: "INR";
  payment_expires_at?: string | null;
  is_test_mode: boolean;
}

export interface CommissionSettingOut {
  id: string;
  scope_type: "global" | "category" | "business";
  category_id?: string | null;
  category_name?: string | null;
  business_id?: string | null;
  business_name?: string | null;
  commission_bps: number;
  commission_percent: string;
  notes?: string | null;
  is_active: boolean;
  updated_at: string;
}

export interface SimulatedSettlementOut {
  id: string;
  settlement_ref: string;
  booking_id: string;
  booking_ref?: string | null;
  business_id: string;
  business_name?: string | null;
  gross_booking_paise: number;
  commission_paise: number;
  refund_adjustment_paise: number;
  net_settlement_paise: number;
  status: string;
  provider_mode: string;
  eligibility_reason?: string | null;
  eligible_at?: string | null;
  settled_at?: string | null;
  notes?: string | null;
  is_test_mode: boolean;
  created_at: string;
}

export interface FinancialLedgerEntryOut {
  id: string;
  booking_id: string;
  business_id: string;
  entry_type: string;
  direction: string;
  amount_paise: number;
  currency: string;
  description: string;
  is_test_mode: boolean;
  created_at: string;
}

export interface OwnerEarningsSummaryResponse {
  total_verified_booking_paise: number;
  platform_commission_paise: number;
  gross_business_earnings_paise: number;
  refund_adjustments_paise: number;
  net_earnings_paise: number;
  on_hold_settlement_paise: number;
  eligible_settlement_paise: number;
  simulated_settled_paise: number;
  settlements: SimulatedSettlementOut[];
  ledger_entries: FinancialLedgerEntryOut[];
  is_test_mode: boolean;
}

export interface AdminFinanceOverviewResponse {
  total_verified_payment_volume_paise: number;
  platform_commission_paise: number;
  business_earnings_paise: number;
  refund_amount_paise: number;
  pending_settlement_paise: number;
  eligible_settlement_paise: number;
  simulated_settled_paise: number;
  total_bookings: number;
  confirmed_or_completed_bookings: number;
  pending_payments_count: number;
  failed_payments_count: number;
  commission_settings: CommissionSettingOut[];
  payments: BookingPaymentSummaryOut[];
  settlements: SimulatedSettlementOut[];
  financial_audit_logs: Array<Record<string, unknown>>;
  is_test_mode: boolean;
}

export interface ServiceSlotAvailabilityOut {
  slot_label: string;
  start_time: string;
  end_time: string;
  capacity: number;
  reserved_count: number;
  remaining_capacity: number;
}

export interface ServiceDateAvailabilityOut {
  date: string;
  weekday: string;
  is_available: boolean;
  is_blocked: boolean;
  total_capacity: number;
  reserved_capacity: number;
  remaining_capacity: number;
  unit_price_paise?: number | null;
  base_price_paise?: number | null;
  discount_percent?: number;
  season_name?: string | null;
  slots: ServiceSlotAvailabilityOut[];
  confirmed_bookings_count: number;
}

export interface ServiceAvailabilityCalendarResponse {
  service_id: string;
  category_slug: string;
  is_temporarily_unavailable: boolean;
  unavailability_reason?: string | null;
  max_bookable_quantity: number;
  start_date?: string | null;
  end_date?: string | null;
  booking_window_days?: number;
  currency?: string;
  days: ServiceDateAvailabilityOut[];
}

export interface OwnerServiceCalendarItemOut {
  service_id: string;
  service_title: string;
  business_id: string;
  business_name: string;
  category_slug: string;
  is_temporarily_unavailable: boolean;
  default_capacity: number;
  upcoming_days: ServiceDateAvailabilityOut[];
}

export interface OwnerAvailabilityOverviewResponse {
  services: OwnerServiceCalendarItemOut[];
}
