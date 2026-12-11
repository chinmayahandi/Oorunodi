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

const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/$/, "");
const supabasePublishableKey = (
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  ""
).trim();
const cloudinaryCloudName = (process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ?? "").trim();

export const env: PublicEnvConfig = {
  appName: (process.env.NEXT_PUBLIC_APP_NAME ?? "").trim() || "OoruNodi",
  appUrl: normalizeUrl(process.env.NEXT_PUBLIC_APP_URL, "http://localhost:3000", "NEXT_PUBLIC_APP_URL"),
  apiUrl: normalizeUrl(
    process.env.NEXT_PUBLIC_API_URL,
    "http://localhost:8000/api/v1",
    "NEXT_PUBLIC_API_URL"
  ),
  supabaseUrl,
  supabasePublishableKey,
  cloudinaryCloudName,
  isDevelopment: process.env.NODE_ENV === "development",
  isProduction: process.env.NODE_ENV === "production",
  supabaseConfigured: Boolean(supabaseUrl && supabasePublishableKey),
  cloudinaryConfigured: Boolean(cloudinaryCloudName),
};
