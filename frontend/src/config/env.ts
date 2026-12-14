export interface PublicEnvConfig {
  readonly appName: string;
  readonly appUrl: string;
  readonly apiUrl: string;
  readonly supabaseUrl: string;
  readonly supabasePublishableKey: string;
  readonly cloudinaryCloudName: string;
  readonly isDevelopment: boolean;
  readonly isProduction: boolean;
  readonly supabaseConfigured: boolean;
  readonly cloudinaryConfigured: boolean;
}

function normalizeUrl(raw: string | undefined, fallback: string, name: string): string {
  const candidate = (raw ?? "").trim() || fallback;
  try {
    const parsed = new URL(candidate);
    return parsed.toString().replace(/\/$/, "");
  } catch {
    if (process.env.NODE_ENV !== "production") {
      console.warn(`[OoruNodi env] Invalid URL for ${name}: "${candidate}". Falling back to ${fallback}.`);
    }
    return fallback;
  }
}

function normalizeApiUrl(raw: string | undefined, fallback: string): string {
  const normalized = normalizeUrl(raw, fallback, "NEXT_PUBLIC_API_URL");
  try {
    const parsed = new URL(normalized);
    const cleanedPath = parsed.pathname.replace(/(?:\/api\/v1)+$/i, "");
    if (!cleanedPath || cleanedPath === "/") {
      return `${parsed.origin}/api/v1`;
    }
    return `${parsed.origin}${cleanedPath.replace(/\/$/, "")}`;
  } catch {
    return fallback;
  }
}

export function isValidSupabaseUrl(raw: string | undefined): boolean {
  const value = (raw ?? "").trim();
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isValidSupabasePublishableKey(raw: string | undefined): boolean {
  const value = (raw ?? "").trim();
  // Accept both modern Supabase publishable keys (sb_publishable_...) and legacy JWT anon keys
  return value.length >= 20 && !/\s/.test(value);
}

function resolveDefaultAppUrl(): string {
  if (process.env.VERCEL === "1" || process.env.NEXT_PUBLIC_VERCEL_URL) {
    if (process.env.VERCEL_ENV === "preview" && process.env.NEXT_PUBLIC_VERCEL_URL) {
      return `https://${process.env.NEXT_PUBLIC_VERCEL_URL}`;
    }
    return "https://oorunodi.online";
  }
  if (
    typeof window !== "undefined" &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1"
  ) {
    return window.location.origin;
  }
  return "http://localhost:3000";
}

function resolveDefaultApiUrl(): string {
  if (process.env.VERCEL === "1" || process.env.NEXT_PUBLIC_VERCEL_URL) {
    return "https://oorunodi.onrender.com/api/v1";
  }
  if (
    typeof window !== "undefined" &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1"
  ) {
    return "https://oorunodi.onrender.com/api/v1";
  }
  return "http://localhost:8000/api/v1";
}

// Direct static property access ensures Next.js inlines NEXT_PUBLIC_* values into browser bundles
const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/$/, "");
const supabasePublishableKey = (
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  ""
).trim();
const cloudinaryCloudName = (process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ?? "").trim();

export const env: PublicEnvConfig = {
  appName: (process.env.NEXT_PUBLIC_APP_NAME ?? "").trim() || "OoruNodi",
  appUrl: normalizeUrl(process.env.NEXT_PUBLIC_APP_URL, resolveDefaultAppUrl(), "NEXT_PUBLIC_APP_URL"),
  apiUrl: normalizeApiUrl(process.env.NEXT_PUBLIC_API_URL, resolveDefaultApiUrl()),
  supabaseUrl,
  supabasePublishableKey,
  cloudinaryCloudName,
  isDevelopment: process.env.NODE_ENV === "development",
  isProduction: process.env.NODE_ENV === "production",
  supabaseConfigured:
    isValidSupabaseUrl(supabaseUrl) && isValidSupabasePublishableKey(supabasePublishableKey),
  cloudinaryConfigured: Boolean(cloudinaryCloudName),
};
