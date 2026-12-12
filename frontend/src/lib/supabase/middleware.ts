import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { isValidSupabasePublishableKey, isValidSupabaseUrl } from "@/config/env";
import { sanitizeRedirectPath } from "@/lib/auth-validation";

interface CookieToSet {
  name: string;
  value: string;
  options: CookieOptions;
}

const PROTECTED_PREFIXES = ["/tourist", "/business", "/admin"] as const;

function isProtectedRoute(pathname: string): boolean {
  if (pathname === "/admin/login") return false;
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function hasSupabaseSessionCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith("sb-") && cookie.name.includes("auth-token"));
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const response = NextResponse.next({ request });
  const pathname = request.nextUrl.pathname;
  const protectedRoute = isProtectedRoute(pathname);
  const hasSessionCookie = hasSupabaseSessionCookie(request);

  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/$/, "");
  const supabaseKey = (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ""
  ).trim();
  const hasSupabaseConfig =
    isValidSupabaseUrl(supabaseUrl) && isValidSupabasePublishableKey(supabaseKey);

  // Fast-path public visitors without session cookies (0ms network overhead)
  if (!protectedRoute && !hasSessionCookie) {
    return response;
  }

  // Fast-path unauthenticated hits on protected routes when no session cookie exists
  if (protectedRoute && (!hasSupabaseConfig || !hasSessionCookie)) {
    const target = pathname.startsWith("/admin") ? "/admin/login" : "/login";
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = target;
    redirectUrl.searchParams.set("reason", "auth_required");
    redirectUrl.searchParams.set("next", sanitizeRedirectPath(pathname, "/"));
    return NextResponse.redirect(redirectUrl);
  }

  if (!hasSupabaseConfig) {
    return response;
  }

  // Only perform remote Supabase session verification on protected routes (never block public pages)
  if (!protectedRoute) {
    return response;
  }

  let nextResponse = response;
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        nextResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          nextResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const loginPath = pathname.startsWith("/admin") ? "/admin/login" : "/login";
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = loginPath;
    redirectUrl.searchParams.set("next", sanitizeRedirectPath(pathname, "/"));
    return NextResponse.redirect(redirectUrl);
  }

  return nextResponse;
}
