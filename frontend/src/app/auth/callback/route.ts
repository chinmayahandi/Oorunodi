import { NextRequest, NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";

import { env } from "@/config/env";
import { sanitizeRedirectPath } from "@/lib/auth-validation";
import { getSupabaseServerClient } from "@/lib/supabase/server";

function resolveCallbackTarget(rawNext: string | null, type: EmailOtpType | null): string {
  if (rawNext) {
    return sanitizeRedirectPath(rawNext, "/login");
  }
  switch (type) {
    case "recovery":
      return "/reset-password";
    case "invite":
      return "/reset-password?invited=1";
    case "email_change":
      return "/login?email_changed=1";
    default:
      return "/login?verified=1";
  }
}

async function schedulePostVerificationWelcome(accessToken: string | undefined): Promise<void> {
  if (!accessToken) return;
  try {
    await fetch(`${env.apiUrl}/auth/welcome`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Failure or timeout of optional welcome email must never block verification redirects
  }
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const errorDesc = searchParams.get("error_description") ?? searchParams.get("error");
  const next = resolveCallbackTarget(searchParams.get("next"), type);

  if (errorDesc) {
    return NextResponse.redirect(
      `${origin}/verify-email?error=${encodeURIComponent(errorDesc)}`
    );
  }

  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(
      `${origin}/verify-email?error=${encodeURIComponent("Authentication service is not configured.")}`
    );
  }

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      if (type !== "recovery" && type !== "invite") {
        await schedulePostVerificationWelcome(data.session?.access_token);
      }
      return NextResponse.redirect(`${origin}${next}`);
    }
    const errTarget = type === "recovery" ? "/reset-password" : "/verify-email";
    return NextResponse.redirect(
      `${origin}${errTarget}?error=${encodeURIComponent("This verification link is invalid or has expired.")}`
    );
  }

  if (tokenHash && type) {
    const { data, error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    if (!error) {
      if (type !== "recovery" && type !== "invite") {
        await schedulePostVerificationWelcome(data.session?.access_token);
      }
      return NextResponse.redirect(`${origin}${next}`);
    }
    const errTarget = type === "recovery" ? "/reset-password" : "/verify-email";
    return NextResponse.redirect(
      `${origin}${errTarget}?error=${encodeURIComponent("This verification link is invalid or has expired.")}`
    );
  }

  return NextResponse.redirect(
    `${origin}/verify-email?error=${encodeURIComponent("Invalid or expired verification link.")}`
  );
}
