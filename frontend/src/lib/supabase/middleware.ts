import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { env } from "@/config/env";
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

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });
  const pathname = request.nextUrl.pathname;

  if (!env.supabaseConfigured) {
    if (isProtectedRoute(pathname)) {
      const target = pathname.startsWith("/admin") ? "/admin/login" : "/login";
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = target;
      redirectUrl.searchParams.set("reason", "auth_required");
      redirectUrl.searchParams.set("next", sanitizeRedirectPath(pathname, "/"));
      return NextResponse.redirect(redirectUrl);
    }
    return response;
  }

  const supabase = createServerClient(env.supabaseUrl, env.supabasePublishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && isProtectedRoute(pathname)) {
    const loginPath = pathname.startsWith("/admin") ? "/admin/login" : "/login";
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = loginPath;
    redirectUrl.searchParams.set("next", sanitizeRedirectPath(pathname, "/"));
    return NextResponse.redirect(redirectUrl);
  }

  return response;
}
