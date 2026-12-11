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
    razorpay: boolean;
    gemini: boolean;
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

export interface BusinessSummary {
  id: string;
  registration_ref: string;
  business_name: string;
  verification_status: "draft" | "pending" | "approved" | "rejected" | "suspended";
  publication_status: "draft" | "published" | "unpublished" | "archived";
  onboarding_completed: boolean;
  registered_at?: string | null;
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
  businesses: BusinessSummary[];
  next_phase_notice: string;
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
