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
import { useLocale } from "@/hooks/use-locale";
import { useToast } from "@/hooks/use-toast";
import {
  isValidEmail,
  resolveDashboardRoute,
  sanitizeRedirectPath,
} from "@/lib/auth-validation";
import {
  AuthServiceError,
  fetchAuthMeWithRefresh,
  formatAuthError,
  loginWithPassword,
  logoutAccount,
} from "@/services/auth.service";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status, profile, refreshProfile } = useAuth();
  const { t } = useLocale();
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const reason = searchParams.get("reason");
  const nextPath = sanitizeRedirectPath(searchParams.get("next"), "");

  // Redirect already-authenticated non-admin sessions cleanly without loops
  useEffect(() => {
    if (status === "authenticated" && profile && !submitting) {
      if (profile.roles.includes("admin")) {
        return;
      }
      const target =
        nextPath && !nextPath.startsWith("/admin")
          ? nextPath
          : resolveDashboardRoute(profile.roles);
      if (target && target !== "/login") {
        router.replace(target);
      }
    }
  }, [status, profile, submitting, nextPath, router]);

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

      const { response: profileRes } = await fetchAuthMeWithRefresh(token);
      const roles = profileRes.data.roles;

      if (roles.includes("admin")) {
        await logoutAccount();
        router.push("/admin/login");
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
        // Clear stale partial session if backend verification/profile check rejected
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
      badge={<Badge variant="forest">Tourist &amp; Business Login</Badge>}
      title={t("Sign in to OoruNodi", "ಊರು ನೋಡಿಗೆ ಲಾಗಿನ್ ಆಗಿ")}
      titleKn="ಪ್ರವಾಸಿಗರು ಮತ್ತು ಸ್ಥಳೀಯ ಉದ್ಯಮಿಗಳ ಪ್ರವೇಶ"
      subtitle="Access your tourist portal or business owner account using your verified email and password."
    >
      <div className="space-y-4">
        {reason === "auth_required" && (
          <div className="rounded-xl border border-coastal/30 bg-coastal/8 p-3 text-xs text-ink">
            Please sign in with an authorized account to access that workspace.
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
              Administrator Login (MFA Required)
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
