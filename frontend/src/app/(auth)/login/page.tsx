"use client";

import React, { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

import { OoruNodiBrand } from "@/components/branding/OoruNodiBrand";
import { ErrorState } from "@/components/common/ErrorState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { env } from "@/config/env";
import { BRANDING } from "@/constants/branding";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import {
  isValidEmail,
  resolvePostLoginRoute,
  resolvePrimaryRole,
  sanitizeRedirectPath,
} from "@/lib/auth-validation";
import { optimizeCloudinaryUrl } from "@/lib/cloudinary-url";
import {
  AuthServiceError,
  checkAdminAccess,
  fetchAuthMeWithRefresh,
  formatLoginAuthError,
  getMfaAssuranceLevel,
  loginWithPassword,
  logoutAccount,
} from "@/services/auth.service";

function UnifiedLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status, profile, accessToken, setVerifiedAuthState } = useAuth();
  const { toast } = useToast();

  const reason = searchParams.get("reason");
  const verifiedNotice = searchParams.get("verified") === "1";
  const emailChangedNotice = searchParams.get("email_changed") === "1";
  const nextPath = sanitizeRedirectPath(searchParams.get("next"), "");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const heroImageSrc =
    optimizeCloudinaryUrl(BRANDING.publicImages.hampiChariot, 1600) ??
    BRANDING.publicImages.hampiChariot;

  // Redirect already-authenticated sessions automatically based on verified database roles
  useEffect(() => {
    if (status !== "authenticated" || !profile || submitting) {
      return;
    }

    const primaryRole = resolvePrimaryRole(profile.roles);
    if (!primaryRole) {
      router.replace("/unauthorized?reason=missing_role");
      return;
    }

    if (primaryRole === "admin") {
      getMfaAssuranceLevel()
        .then(async (aal) => {
          if (aal.currentLevel === "aal2" && accessToken) {
            await checkAdminAccess(accessToken).catch(() => undefined);
            router.replace("/admin");
          } else {
            router.replace("/admin/login?mfa=required");
          }
        })
        .catch(() => {
          router.replace("/admin/login?mfa=required");
        });
      return;
    }

    const target = resolvePostLoginRoute(profile.roles, nextPath);
    if (target && target !== "/login") {
      router.replace(target);
    }
  }, [status, profile, accessToken, submitting, nextPath, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setErrorMessage(null);
    setNeedsVerification(false);

    if (!isValidEmail(email)) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }
    if (!password) {
      setErrorMessage("Please enter your password.");
      return;
    }

    setSubmitting(true);
    let signedInSupabase = false;
    try {
      const authData = await loginWithPassword(email, password);
      const token = authData.session?.access_token;
      if (!token) {
        throw new AuthServiceError("Something went wrong. Please try again.");
      }
      signedInSupabase = true;

      // Always verify profile and authorized role strictly from FastAPI + PostgreSQL
      const { response: profileRes, accessToken: freshToken } =
        await fetchAuthMeWithRefresh(token);
      const roles = profileRes.data.roles;
      const primaryRole = resolvePrimaryRole(roles);

      if (!primaryRole) {
        await logoutAccount();
        router.replace("/unauthorized?reason=missing_role");
        return;
      }

      if (primaryRole === "admin") {
        const aal = await getMfaAssuranceLevel();
        if (authData.session) {
          setVerifiedAuthState(authData.session, profileRes.data);
        }
        if (aal.currentLevel === "aal2") {
          await checkAdminAccess(freshToken);
          toast({
            title: "Signed in",
            description: `Welcome back, ${profileRes.data.full_name}.`,
            variant: "success",
          });
          router.replace("/admin");
          router.refresh();
          return;
        }
        router.replace("/admin/login?mfa=pending");
        router.refresh();
        return;
      }

      if (authData.session) {
        setVerifiedAuthState(authData.session, profileRes.data);
      }
      toast({
        title: "Signed in",
        description: `Welcome back, ${profileRes.data.full_name}.`,
        variant: "success",
      });

      const targetDestination = resolvePostLoginRoute(roles, nextPath);
      router.replace(targetDestination);
      router.refresh();
    } catch (err) {
      if (signedInSupabase) {
        await logoutAccount().catch(() => undefined);
      }
      const formatted = formatLoginAuthError(err);
      setNeedsVerification(formatted.needsVerification);
      setErrorMessage(formatted.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF7F0] lg:grid lg:grid-cols-2">
      {/* Top Hero on Mobile / Left Visual Split Panel on Desktop */}
      <div className="relative h-[340px] w-full shrink-0 overflow-hidden bg-[#E7DEC8] sm:h-[380px] lg:h-auto lg:min-h-screen">
        <Image
          src={heroImageSrc}
          alt="Hampi Stone Chariot at sunrise in Karnataka"
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 50vw"
          className="object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#FAF7F0]/90 via-[#FAF7F0]/25 to-transparent lg:from-[#FAF7F0]/88 lg:via-[#FAF7F0]/15 lg:to-black/15"
        />

        {/* Brand Lockup: Centered at top on Mobile, Top-left on Desktop */}
        <div className="relative z-10 flex justify-center pt-10 lg:justify-start lg:px-10 lg:pt-10">
          <OoruNodiBrand size="lg" centered className="lg:items-start lg:text-left" />
        </div>
      </div>

      {/* Rounded Cream Sheet on Mobile / Right Centered Panel on Desktop */}
      <main className="relative z-20 -mt-7 flex flex-1 flex-col justify-center rounded-t-[28px] bg-[#FAF7F0] px-6 pt-8 pb-10 shadow-[0_-10px_28px_rgba(23,43,36,0.08)] lg:mt-0 lg:rounded-none lg:px-12 lg:py-12 lg:shadow-none">
        <div className="oon-fade-up mx-auto w-full max-w-[390px]">
          <h1 className="font-brand-serif text-center text-[32px] font-bold tracking-tight text-[#0F4C2E] sm:text-[36px] lg:text-left">
            Welcome back
          </h1>

          {!env.supabaseConfigured && (
            <div
              role="status"
              className="mt-4 rounded-xl border border-[#F2B418]/50 bg-white p-3.5 text-xs text-[#172B24]"
            >
              Unable to connect right now. Please try again shortly.
            </div>
          )}

          {verifiedNotice && (
            <div className="mt-4 rounded-xl border border-[#0E5B37]/25 bg-white p-3 text-xs font-medium text-[#172B24]">
              Your email address has been verified. Sign in below to continue.
            </div>
          )}

          {emailChangedNotice && (
            <div className="mt-4 rounded-xl border border-[#0E5B37]/25 bg-white p-3 text-xs font-medium text-[#172B24]">
              Email update confirmed. Sign in with your verified email address.
            </div>
          )}

          {reason === "auth_required" && (
            <div className="mt-4 rounded-xl border border-[#E7E2D8] bg-white p-3 text-xs text-[#172B24]">
              Please sign in to continue.
            </div>
          )}

          {errorMessage && (
            <div className="mt-4 space-y-2">
              <ErrorState title="Sign-in unsuccessful" message={errorMessage} />
              {needsVerification && (
                <Button variant="secondary" size="sm" className="min-h-[44px] w-full" asChild>
                  <Link
                    href={`/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`}
                  >
                    Resend Verification Email
                  </Link>
                </Button>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <Input
              label="Email address"
              name="email"
              type="email"
              placeholder="Enter your email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              className="h-12 rounded-xl border-[#D5CFC3] bg-white text-sm text-[#172B24] placeholder:text-[#7B8881] focus-visible:ring-[#0E5B37]"
            />

            <div className="space-y-1.5">
              <PasswordInput
                label="Password"
                name="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                className="h-12 rounded-xl border-[#D5CFC3] bg-white pr-11 text-sm text-[#172B24] placeholder:text-[#7B8881] focus-visible:ring-[#0E5B37]"
              />
              <div className="flex justify-end pt-0.5">
                <Link
                  href="/forgot-password"
                  className="inline-flex min-h-[32px] items-center text-[13px] font-semibold text-[#0E5B37] hover:text-[#064E3B] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="mt-2 h-12 w-full rounded-xl bg-[#0E5B37] text-base font-semibold text-white hover:bg-[#064E3B]"
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <span>Sign in</span>
              )}
            </Button>
          </form>

          <p className="mt-6 border-t border-[#E7E2D8] pt-5 text-center text-sm text-[#49574F]">
            New to OoruNodi?{" "}
            <Link
              href="/register"
              className="font-semibold text-[#0E5B37] hover:text-[#064E3B] hover:underline"
            >
              Create account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF7F0]" />}>
      <UnifiedLoginContent />
    </Suspense>
  );
}
