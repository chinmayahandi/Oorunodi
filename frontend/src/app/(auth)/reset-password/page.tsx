"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react";

import { AuthCardLayout } from "@/components/auth/AuthCardLayout";
import { PasswordStrengthMeter } from "@/components/auth/PasswordStrengthMeter";
import { ErrorState } from "@/components/common/ErrorState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { useToast } from "@/hooks/use-toast";
import { evaluatePasswordStrength } from "@/lib/auth-validation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  logoutAccount,
  triggerPasswordChangedNotification,
  updatePasswordAfterRecovery,
} from "@/services/auth.service";

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const linkError = searchParams.get("error_description") ?? searchParams.get("error");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(linkError);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const strength = evaluatePasswordStrength(password);
    if (!strength.isValid) {
      setErrorMsg(
        "Password must be at least 8 characters and include uppercase, lowercase, and a number."
      );
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      await updatePasswordAfterRecovery(password);
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (data.session?.access_token) {
          await triggerPasswordChangedNotification(data.session.access_token);
        }
      }
      // Revoke recovery session and prompt fresh login with new credentials
      await logoutAccount();
      setDone(true);
      toast({
        title: "Password updated",
        description: "Please sign in with your new password.",
        variant: "success",
      });
      setTimeout(() => router.push("/login"), 1200);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "This recovery link is invalid or has expired. Request a new reset email."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardLayout
      badge={<Badge variant="coastal">Set New Password</Badge>}
      title="Reset your password"
      subtitle="Choose a strong new password for your OoruNodi account."
    >
      <div className="space-y-4">
        {errorMsg && (
          <div className="space-y-2">
            <ErrorState title="Recovery link error" message={errorMsg} />
            <Button variant="secondary" size="sm" className="w-full" asChild>
              <Link href="/forgot-password">Request New Reset Link</Link>
            </Button>
          </div>
        )}

        {done ? (
          <div className="space-y-4 rounded-xl border border-forest/30 bg-forest/8 p-4 text-sm text-ink">
            <div className="flex items-center gap-2 font-semibold text-forest">
              <CheckCircle2 className="size-4" />
              Password reset confirmed
            </div>
            <p className="text-xs text-secondary-ink">
              Your previous recovery session has been closed. Redirecting you to Sign In...
            </p>
            <Button variant="primary" size="sm" asChild>
              <Link href="/login">Go to Sign In</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-2">
              <PasswordInput
                label="New Password"
                placeholder="Enter a strong new password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="new-password"
              />
              <PasswordStrengthMeter password={password} />
            </div>

            <PasswordInput
              label="Confirm New Password"
              placeholder="Re-enter your new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              autoComplete="new-password"
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full"
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Updating password...
                </>
              ) : (
                <>
                  <ShieldCheck className="size-4" />
                  Confirm Password Reset
                </>
              )}
            </Button>
          </form>
        )}
      </div>
    </AuthCardLayout>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-cream" />}>
      <ResetPasswordContent />
    </Suspense>
  );
}
