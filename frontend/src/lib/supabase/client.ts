import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

import { env } from "@/config/env";

let cachedClient: SupabaseClient | null = null;

export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (!env.supabaseConfigured) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createBrowserClient(env.supabaseUrl, env.supabasePublishableKey);
  }
  return cachedClient;
}
