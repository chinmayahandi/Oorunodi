"use client";

import React, { Suspense, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, ShieldCheck } from "lucide-react";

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
  fetchAuthMe,
  getMfaAssuranceLevel,
  listVerifiedTotpFactors,
  loginWithPassword,
  logoutAccount,
  verifyTotpCode,
} from "@/services/auth.service";

type AdminStep = "credentials" | "mfa_enroll" | "mfa_verify";

function AdminLoginContent() {
  const router = useRouter();
  const { refreshProfile } = useAuth();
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

  const finalizeAdminVerification = async (accessToken: string) => {
    const adminCheck = await checkAdminAccess(accessToken);
    if (!adminCheck.data.access_granted || !adminCheck.data.mfa_verified) {
      throw new Error("Administrator MFA verification could not be confirmed.");
    }
    await refreshProfile();
    toast({
      title: "Administrator verified",
      description: "Multi-factor authentication confirmed.",
      variant: "success",
    });
    router.push("/admin");
    router.refresh();
  };

  const handleCredentialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isValidEmail(email) || !password) {
      setErrorMsg("Enter valid administrator credentials.");
      return;
    }

    setLoading(true);
    try {
      const authRes = await loginWithPassword(email, password);
      const token = authRes.session?.access_token;
      if (!token) {
        throw new Error("Authentication session unavailable.");
      }

      const meRes = await fetchAuthMe(token);
      if (!meRes.data.roles.includes("admin")) {
        await logoutAccount();
        router.push("/unauthorized");
        return;
      }

      const aal = await getMfaAssuranceLevel();
      if (aal.currentLevel === "aal2") {
        await finalizeAdminVerification(token);
        return;
      }

      const factors = await listVerifiedTotpFactors();
      const verifiedFactor = factors.find((f) => f.status === "verified");
      if (verifiedFactor) {
        setFactorId(verifiedFactor.id);
        setStep("mfa_verify");
        return;
      }

      // First-time admin provisioning requires enrolling a TOTP authenticator
      const enrolled = await enrollTotpFactor("OoruNodi Admin TOTP");
      setFactorId(enrolled.id);
      setQrSvgDataUri(enrolled.totp.qr_code);
      setTotpSecret(enrolled.totp.secret);
      setStep("mfa_enroll");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Administrator authentication failed.");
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

  return (
    <AuthCardLayout
      badge={<Badge variant="cultural">Restricted Administrator Access</Badge>}
      title="Administrator Sign In"
      titleKn="ಆಡಳಿತ ಮಂಡಳಿ ಪ್ರವೇಶ (MFA ಕಡ್ಡಾಯ)"
      subtitle="Administrator accounts are provisioned server-side only and require Multi-Factor Authentication (AAL2)."
    >
      <div className="space-y-4">
        {errorMsg && <ErrorState title="Security Verification Error" message={errorMsg} />}

        {step === "credentials" && (
          <form onSubmit={handleCredentialSubmit} className="space-y-4" noValidate>
            <Input
              label="Administrator Email"
              type="email"
              placeholder="Provisioned admin email"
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
                  Enroll your authenticator app (one-time setup)
                </p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrSvgDataUri}
                  alt="TOTP Authenticator QR Code"
                  className="mx-auto size-40 rounded-xl border border-border bg-white p-2"
                />
                {totpSecret && (
                  <p className="text-[11px] text-secondary-ink">
                    Manual secret: <code className="font-mono text-ink">{totpSecret}</code>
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
          </form>
        )}

        <p className="border-t border-border pt-4 text-center text-xs text-secondary-ink">
          Public registration for administrator accounts is permanently disabled.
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
