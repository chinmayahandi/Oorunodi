import { revalidateTag } from "next/cache";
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
 * Protected cache invalidation endpoint for MFA-verified administrators.
 * Immediately purges affected Next.js ISR tags when businesses or listings change.
 */
export async function POST(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.toLowerCase().startsWith("bearer ")) {
    return NextResponse.json(
      { success: false, message: "Administrator Bearer token required." },
      { status: 401 }
    );
  }

  try {
    const verifyRes = await fetch(`${env.apiUrl.replace(/\/$/, "")}/admin/me`, {
      method: "GET",
      headers: { Authorization: authHeader, Accept: "application/json" },
      cache: "no-store",
    });

    if (!verifyRes.ok) {
      return NextResponse.json(
        { success: false, message: "Administrator MFA verification required." },
        { status: verifyRes.status }
      );
    }

    const body = (await request.json().catch(() => ({}))) as { tags?: unknown };
    const requestedTags = Array.isArray(body.tags)
      ? body.tags.filter((t): t is string => typeof t === "string" && ALLOWED_PUBLIC_TAGS.has(t))
      : Array.from(ALLOWED_PUBLIC_TAGS);

    const invalidated = requestedTags.length > 0 ? requestedTags : Array.from(ALLOWED_PUBLIC_TAGS);
    for (const tag of invalidated) {
      revalidateTag(tag);
    }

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
