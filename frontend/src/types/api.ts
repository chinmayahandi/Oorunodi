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
