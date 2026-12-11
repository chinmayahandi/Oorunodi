"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, LogIn, ShieldCheck } from "lucide-react";

import { AuthCardLayout } from "@/components/auth/AuthCardLayout";
import { ErrorState } from "@/components/common/ErrorState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import {
  isValidEmail,
  resolveDashboardRoute,
  resolvePrimaryRole,
  sanitizeRedirectPath,
} from "@/lib/auth-validation";
import {
  AuthServiceError,
  checkAdminAccess,
  fetchAuthMeWithRefresh,
  formatAuthError,
  getMfaAssuranceLevel,
  loginWithPassword,
  logoutAccount,
} from "@/services/auth.service";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status, profile, accessToken, refreshProfile } = useAuth();
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const reason = searchParams.get("reason");
  const verifiedNotice = searchParams.get("verified") === "1";
  const emailChangedNotice = searchParams.get("email_changed") === "1";
  const nextPath = sanitizeRedirectPath(searchParams.get("next"), "");

  // Route already-authenticated sessions using database-verified role precedence
  useEffect(() => {
    if (status !== "authenticated" || !profile || submitting) return;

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

    const defaultDestination = resolveDashboardRoute(profile.roles);
    const target =
      nextPath && !nextPath.startsWith("/admin") ? nextPath : defaultDestination;
    if (target && target !== "/login") {
      router.replace(target);
    }
  }, [status, profile, accessToken, submitting, nextPath, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
        throw new AuthServiceError("No active session returned. Please try again.");
      }
      signedInSupabase = true;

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
        await refreshProfile();
        if (aal.currentLevel === "aal2") {
          await checkAdminAccess(freshToken);
          toast({
            title: "Administrator signed in",
            description: `Welcome back, ${profileRes.data.full_name}.`,
            variant: "success",
          });
          router.push("/admin");
          router.refresh();
          return;
        }
        // Preserve the verified AAL1 session and complete MFA directly on /admin/login
        router.push("/admin/login?mfa=pending");
        router.refresh();
        return;
      }

      await refreshProfile();
      toast({
        title: "Signed in",
        description: `Welcome back, ${profileRes.data.full_name}.`,
        variant: "success",
      });

      const defaultDestination = resolveDashboardRoute(roles);
      const target =
        nextPath && !nextPath.startsWith("/admin") ? nextPath : defaultDestination;
      router.push(target);
      router.refresh();
    } catch (err) {
      if (signedInSupabase) {
        await logoutAccount().catch(() => undefined);
      }
      const formatted = formatAuthError(err);
      setNeedsVerification(formatted.needsVerification);
      setErrorMessage(formatted.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardLayout
      badge={<Badge variant="forest">Account Sign In</Badge>}
      title="Sign in to OoruNodi"
      subtitle="Access your tourist or business owner portal using your registered email and password."
    >
      <div className="space-y-4">
        {verifiedNotice && (
          <div className="rounded-xl border border-forest/30 bg-forest/8 p-3 text-xs font-medium text-ink">
            Your email address has been verified. Sign in below to continue to your dashboard.
          </div>
        )}

        {emailChangedNotice && (
          <div className="rounded-xl border border-forest/30 bg-forest/8 p-3 text-xs font-medium text-ink">
            Email update confirmed. Sign in with your verified email address.
          </div>
        )}

        {reason === "auth_required" && (
          <div className="rounded-xl border border-coastal/30 bg-coastal/8 p-3 text-xs text-ink">
            Please sign in with an authorized account to access that portal.
          </div>
        )}

        {errorMessage && (
          <div className="space-y-2">
            <ErrorState title="Sign-in failed" message={errorMessage} />
            {needsVerification && (
              <Button variant="secondary" size="sm" className="w-full" asChild>
                <Link href={`/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`}>
                  Resend Verification Email
                </Link>
              </Button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Input
            label="Email Address"
            type="email"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />

          <div className="space-y-1.5">
            <PasswordInput
              label="Password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
            <div className="flex justify-end">
              <Link
                href="/forgot-password"
                className="text-xs font-semibold text-forest hover:underline"
              >
                Forgot password?
              </Link>
            </div>
          </div>

          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Signing in...
              </>
            ) : (
              <>
                <LogIn className="size-4" />
                Sign In
              </>
            )}
          </Button>
        </form>

        <div className="space-y-2 border-t border-border pt-4 text-center text-xs text-secondary-ink">
          <p>
            New to OoruNodi?{" "}
            <Link href="/register" className="font-semibold text-forest hover:underline">
              Create a Tourist or Business Owner account
            </Link>
          </p>
          <p>
            <Link
              href="/admin/login"
              className="inline-flex items-center gap-1 font-medium text-secondary-ink hover:text-ink"
            >
              <ShieldCheck className="size-3.5 text-forest" />
              Administrator Sign In
            </Link>
          </p>
        </div>
      </div>
    </AuthCardLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-cream" />}>
      <LoginFormContent />
    </Suspense>
  );
}
