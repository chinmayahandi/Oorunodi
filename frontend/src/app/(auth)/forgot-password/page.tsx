"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, KeyRound, Loader2 } from "lucide-react";

import { AuthCardLayout } from "@/components/auth/AuthCardLayout";
import { ErrorState } from "@/components/common/ErrorState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isValidEmail } from "@/lib/auth-validation";
import { AuthServiceError, requestPasswordReset } from "@/services/auth.service";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitted(false);

    if (!isValidEmail(email)) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }

    setSending(true);
    try {
      await requestPasswordReset(email);
      // Always display a generic response to avoid account enumeration
      setSubmitted(true);
    } catch (err) {
      if (
        err instanceof AuthServiceError &&
        (err.code === "SUPABASE_NOT_CONFIGURED" ||
          err.code === "RATE_LIMITED" ||
          err.code === "CAPTCHA_REQUIRED" ||
          err.code === "NETWORK_ERROR" ||
          err.code === "REQUEST_TIMEOUT")
      ) {
        setErrorMsg(err.message);
      } else {
        // Generic response preserves privacy even if address is absent
        setSubmitted(true);
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthCardLayout
      badge={<Badge variant="coastal">Password Recovery</Badge>}
      title="Forgot your password?"
      subtitle="Enter your account email and we will send password recovery instructions if an account is registered."
    >
      <div className="space-y-4">
        {errorMsg && <ErrorState title="Recovery unavailable" message={errorMsg} />}

        {submitted && (
          <div className="flex items-start gap-2.5 rounded-xl border border-forest/30 bg-forest/8 p-3.5 text-xs text-ink">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-forest" />
            <div>
              <p className="font-semibold">Recovery instructions processed</p>
              <p className="mt-0.5 text-secondary-ink">
                If an OoruNodi account exists for this email address, a password reset link has
                been sent to your inbox. Check your email or spam folder shortly.
              </p>
            </div>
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

          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={sending}>
            {sending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Sending instructions...
              </>
            ) : (
              <>
                <KeyRound className="size-4" />
                Send Password Reset Link
              </>
            )}
          </Button>
        </form>

        <p className="text-center text-xs text-secondary-ink">
          Remembered your password?{" "}
          <Link href="/login" className="font-semibold text-forest hover:underline">
            Return to Sign In
          </Link>
        </p>
      </div>
    </AuthCardLayout>
  );
}
