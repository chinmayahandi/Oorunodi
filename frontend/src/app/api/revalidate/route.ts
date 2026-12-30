import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

import { env } from "@/config/env";

const ALLOWED_PUBLIC_TAGS = new Set([
  "public-home",
  "public-districts",
  "public-destinations",
  "public-categories",
  "public-businesses",
  "public-services",
  "public-culture",
  "public-events",
  "public-search",
]);

/**
 * Protected cache invalidation endpoint for MFA-verified administrators and verified business owners.
 * Immediately purges affected Next.js ISR tags when businesses or listings change.
 */
export async function POST(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.toLowerCase().startsWith("bearer ")) {
    return NextResponse.json(
      { success: false, message: "Authorized Bearer token required." },
      { status: 401 }
    );
  }

  try {
    const apiBase = env.apiUrl.replace(/\/$/, "");
    let authorized = false;

    const adminRes = await fetch(`${apiBase}/admin/me`, {
      method: "GET",
      headers: { Authorization: authHeader, Accept: "application/json" },
      cache: "no-store",
    });
    if (adminRes.ok) {
      authorized = true;
    } else {
      const meRes = await fetch(`${apiBase}/auth/me`, {
        method: "GET",
        headers: { Authorization: authHeader, Accept: "application/json" },
        cache: "no-store",
      });
      if (meRes.ok) {
        const meJson = (await meRes.json().catch(() => null)) as {
          data?: { roles?: string[] };
        } | null;
        const roles = meJson?.data?.roles ?? [];
        if (roles.includes("business_owner") || roles.includes("admin")) {
          authorized = true;
        }
      }
    }

    if (!authorized) {
      return NextResponse.json(
        { success: false, message: "Administrator or verified business owner authorization required." },
        { status: 403 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      tags?: unknown;
      paths?: unknown;
    };
    const requestedTags = Array.isArray(body.tags)
      ? body.tags.filter((t): t is string => typeof t === "string" && ALLOWED_PUBLIC_TAGS.has(t))
      : Array.from(ALLOWED_PUBLIC_TAGS);

    const invalidated = requestedTags.length > 0 ? requestedTags : Array.from(ALLOWED_PUBLIC_TAGS);
    for (const tag of invalidated) {
      revalidateTag(tag);
    }
    if (Array.isArray(body.paths)) {
      for (const p of body.paths) {
        if (typeof p === "string" && p.startsWith("/")) {
          revalidatePath(p);
        }
      }
    }
    revalidatePath("/destinations/[slug]", "page");
    revalidatePath("/districts/[slug]", "page");
    revalidatePath("/attractions/[slug]", "page");
    revalidatePath("/", "layout");

    return NextResponse.json({
      success: true,
      revalidated: invalidated,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Unable to verify administrator session for cache invalidation." },
      { status: 503 }
    );
  }
}
