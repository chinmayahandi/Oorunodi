"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, MailCheck } from "lucide-react";

import { AuthCardLayout } from "@/components/auth/AuthCardLayout";
import { ErrorState } from "@/components/common/ErrorState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { isValidEmail } from "@/lib/auth-validation";
import { resendVerificationEmail } from "@/services/auth.service";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const initialEmail = searchParams.get("email") ?? "";
  const callbackError = searchParams.get("error");
  const [email, setEmail] = useState(initialEmail);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(callbackError);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSent(false);

    if (!isValidEmail(email)) {
      setErrorMsg("Enter the email address you registered with.");
      return;
    }

    setSending(true);
    try {
      await resendVerificationEmail(email);
      setSent(true);
      toast({
        title: "Verification email requested",
        description: "Check your inbox (or local Supabase Inbucket/SMTP logs) for the link.",
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Could not resend verification email. Confirm Supabase SMTP settings."
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthCardLayout
      badge={<Badge variant="gold">Email Verification</Badge>}
      title="Verify your email address"
      titleKn="ನಿಮ್ಮ ಇಮೇಲ್ ವಿಳಾಸವನ್ನು ದೃಢೀಕರಿಸಿ"
      subtitle="Open the verification link sent to your email address to activate your OoruNodi account."
    >
      <div className="space-y-4">
        {errorMsg && (
          <ErrorState
            title="Verification link notice"
            message={errorMsg}
          />
        )}

        {sent && (
          <div className="flex items-start gap-2.5 rounded-xl border border-forest/30 bg-forest/8 p-3.5 text-xs text-ink">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-forest" />
            <div>
              <p className="font-semibold">Verification request submitted</p>
              <p className="mt-0.5 text-secondary-ink">
                If your Supabase project uses default development email delivery without custom
                SMTP, check your Supabase Auth dashboard logs or local Mailpit/Inbucket inbox.
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleResend} className="space-y-3">
          <Input
            label="Registered Email Address"
            type="email"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Button type="submit" variant="secondary" size="md" className="w-full" disabled={sending}>
            {sending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Sending verification link...
              </>
            ) : (
              <>
                <MailCheck className="size-4" />
                Resend Verification Email
              </>
            )}
          </Button>
        </form>

        <div className="border-t border-border pt-4 text-center">
          <Button variant="primary" size="sm" asChild>
            <Link href="/login">Proceed to Sign In</Link>
          </Button>
        </div>
      </div>
    </AuthCardLayout>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-cream" />}>
      <VerifyEmailContent />
    </Suspense>
  );
}
