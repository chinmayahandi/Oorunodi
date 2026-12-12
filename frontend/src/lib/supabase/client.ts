import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

import { isValidSupabasePublishableKey, isValidSupabaseUrl } from "@/config/env";

let cachedClient: SupabaseClient | null = null;

export function getSupabaseBrowserClient(): SupabaseClient | null {
  // Direct references guarantee Next.js statically embeds these values into browser chunks
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/$/, "");
  const supabaseKey = (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ""
  ).trim();

  if (!isValidSupabaseUrl(supabaseUrl) || !isValidSupabasePublishableKey(supabaseKey)) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createBrowserClient(supabaseUrl, supabaseKey);
  }
  return cachedClient;
}
