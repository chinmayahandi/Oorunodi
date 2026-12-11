"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, LogOut, ShieldCheck } from "lucide-react";

import { AuthCardLayout } from "@/components/auth/AuthCardLayout";
import { ErrorState } from "@/components/common/ErrorState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { isValidEmail } from "@/lib/auth-validation";
import {
  checkAdminAccess,
  enrollTotpFactor,
  fetchAuthMeWithRefresh,
  formatAuthError,
  getMfaAssuranceLevel,
  listAllTotpFactors,
  loginWithPassword,
  logoutAccount,
  unenrollTotpFactor,
  verifyTotpCode,
} from "@/services/auth.service";

type AdminStep = "credentials" | "mfa_enroll" | "mfa_verify";

function AdminLoginContent() {
  const router = useRouter();
  const { status, profile, accessToken, refreshProfile, signOut } = useAuth();
  const { toast } = useToast();

  const [step, setStep] = useState<AdminStep>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qrSvgDataUri, setQrSvgDataUri] = useState<string | null>(null);
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const finalizeAdminVerification = useCallback(
    async (token: string) => {
      const adminCheck = await checkAdminAccess(token);
      if (!adminCheck.data.access_granted || !adminCheck.data.mfa_verified) {
        throw new Error("Administrator MFA verification could not be confirmed.");
      }
      await refreshProfile();
      toast({
        title: "Administrator verified",
        description: "Multi-factor authentication confirmed.",
        variant: "success",
      });
      router.replace("/admin");
      router.refresh();
    },
    [refreshProfile, router, toast]
  );

  const prepareAdminMfaStep = useCallback(
    async (token: string) => {
      const aal = await getMfaAssuranceLevel();
      if (aal.currentLevel === "aal2") {
        await finalizeAdminVerification(token);
        return;
      }

      const allFactors = await listAllTotpFactors();
      const verifiedFactor = allFactors.find((f) => f.status === "verified");
      if (verifiedFactor) {
        setFactorId(verifiedFactor.id);
        setStep("mfa_verify");
        return;
      }

      // Clean up abandoned unverified TOTP factors so enrollment never collides
      for (const stale of allFactors.filter((f) => f.status !== "verified")) {
        await unenrollTotpFactor(stale.id).catch(() => undefined);
      }

      const enrolled = await enrollTotpFactor("OoruNodi Admin Authenticator");
      setFactorId(enrolled.id);
      setQrSvgDataUri(enrolled.totp.qr_code);
      setTotpSecret(enrolled.totp.secret);
      setStep("mfa_enroll");
    },
    [finalizeAdminVerification]
  );

  // If already signed in (e.g. redirected from /login with an AAL1 admin session), resume at MFA
  useEffect(() => {
    if (status !== "authenticated" || !profile || !accessToken || step !== "credentials" || loading) {
      return;
    }
    if (!profile.roles.includes("admin")) {
      router.replace("/unauthorized");
      return;
    }
    setLoading(true);
    prepareAdminMfaStep(accessToken)
      .catch((err) => {
        setErrorMsg(formatAuthError(err).message);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [status, profile, accessToken, step, loading, prepareAdminMfaStep, router]);

  const handleCredentialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isValidEmail(email) || !password) {
      setErrorMsg("Enter valid administrator credentials.");
      return;
    }

    setLoading(true);
    let signedIn = false;
    try {
      const authRes = await loginWithPassword(email, password);
      const token = authRes.session?.access_token;
      if (!token) {
        throw new Error("Authentication session unavailable.");
      }
      signedIn = true;

      const { response: meRes, accessToken: freshToken } = await fetchAuthMeWithRefresh(token);
      if (!meRes.data.roles.includes("admin")) {
        await logoutAccount();
        router.push("/unauthorized");
        return;
      }

      await prepareAdminMfaStep(freshToken);
    } catch (err) {
      if (signedIn) {
        await logoutAccount().catch(() => undefined);
      }
      setErrorMsg(formatAuthError(err).message);
    } finally {
      setLoading(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!factorId || totpCode.trim().length < 6) {
      setErrorMsg("Enter the 6-digit verification code from your authenticator app.");
      return;
    }

    setLoading(true);
    try {
      const verifyData = await verifyTotpCode(factorId, totpCode);
      const nextToken = verifyData.access_token;
      if (!nextToken) {
        throw new Error("Updated MFA session token was not issued.");
      }
      await finalizeAdminVerification(nextToken);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Invalid MFA code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchAccount = async () => {
    await signOut();
    setStep("credentials");
    setFactorId(null);
    setQrSvgDataUri(null);
    setTotpSecret(null);
    setTotpCode("");
    setErrorMsg(null);
  };

  return (
    <AuthCardLayout
      badge={<Badge variant="cultural">Restricted Administrator Access</Badge>}
      title="Administrator Sign In"
      subtitle="Sign in with an authorized administrator account and verify with Multi-Factor Authentication."
    >
      <div className="space-y-4">
        {errorMsg && <ErrorState title="Security Verification Error" message={errorMsg} />}

        {step === "credentials" && (
          <form onSubmit={handleCredentialSubmit} className="space-y-4" noValidate>
            <Input
              label="Administrator Email"
              type="email"
              placeholder="admin@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
            <PasswordInput
              label="Password"
              placeholder="Enter administrator password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Verifying credentials...
                </>
              ) : (
                <>
                  <KeyRound className="size-4" />
                  Continue to MFA Verification
                </>
              )}
            </Button>
          </form>
        )}

        {(step === "mfa_enroll" || step === "mfa_verify") && (
          <form onSubmit={handleMfaSubmit} className="space-y-4" noValidate>
            {step === "mfa_enroll" && qrSvgDataUri && (
              <div className="space-y-3 rounded-2xl border border-border bg-cream/70 p-4 text-center">
                <p className="text-xs font-semibold text-ink">
                  Scan this QR code in your authenticator app (one-time setup)
                </p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrSvgDataUri}
                  alt="TOTP Authenticator QR Code"
                  className="mx-auto size-40 rounded-xl border border-border bg-white p-2"
                />
                {totpSecret && (
                  <p className="text-[11px] text-secondary-ink">
                    Manual key: <code className="font-mono text-ink">{totpSecret}</code>
                  </p>
                )}
              </div>
            )}

            <Input
              label="6-Digit Authenticator Code"
              inputMode="numeric"
              maxLength={6}
              placeholder="123456"
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
              required
              autoComplete="one-time-code"
            />

            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Verifying MFA code...
                </>
              ) : (
                <>
                  <ShieldCheck className="size-4" />
                  Verify &amp; Enter Admin Console
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={handleSwitchAccount}
            >
              <LogOut className="size-3.5" />
              Sign Out &amp; Use Different Account
            </Button>
          </form>
        )}

        <p className="border-t border-border pt-4 text-center text-xs text-secondary-ink">
          Administrator access is restricted to authorized accounts with MFA enabled.
        </p>
      </div>
    </AuthCardLayout>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-cream" />}>
      <AdminLoginContent />
    </Suspense>
  );
}
