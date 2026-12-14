"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, LogOut, Mail, ShieldCheck } from "lucide-react";

import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import {
  TouristGuardShell,
  type TouristSessionContextValue,
} from "@/components/tourist/TouristGuardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { evaluatePasswordStrength } from "@/lib/auth-validation";
import {
  fetchAuthSession,
  requestPasswordReset,
  triggerPasswordChangedNotification,
  updatePasswordAfterRecovery,
} from "@/services/auth.service";
import type { AuthSessionSummary } from "@/types/api";

function TouristSettingsContent({ accessToken, profile }: TouristSessionContextValue) {
  const router = useRouter();
  const { signOut } = useAuth();
  const { toast } = useToast();

  const [sessionInfo, setSessionInfo] = useState<AuthSessionSummary | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [updatingPwd, setUpdatingPwd] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchAuthSession(accessToken)
      .then((res) => setSessionInfo(res.data))
      .catch(() => undefined);
  }, [accessToken]);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const strength = evaluatePasswordStrength(newPassword);
    if (!strength.isValid) {
      setErrorMsg("Password must be at least 8 characters with uppercase, lowercase, number, and symbol.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }
    setUpdatingPwd(true);
    try {
      await updatePasswordAfterRecovery(newPassword);
      await triggerPasswordChangedNotification(accessToken);
      setNewPassword("");
      setConfirmPassword("");
      toast({
        title: "Password updated",
        description: "Your account password has been updated securely.",
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update password.");
    } finally {
      setUpdatingPwd(false);
    }
  };

  const handleSendResetEmail = async () => {
    setSendingReset(true);
    setErrorMsg(null);
    try {
      await requestPasswordReset(profile.email);
      toast({
        title: "Recovery link sent",
        description: `Check ${profile.email} for your OoruNodi password reset instructions.`,
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not send password reset email.");
    } finally {
      setSendingReset(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Account &amp; Security Settings"
        description="Manage your password, session assurance, and account sign-out."
      />

      {errorMsg && <ErrorState title="Security Notice" message={errorMsg} />}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <DashboardPanel
          title="Change Password"
          description="Use a strong unique password with at least 8 characters"
          className="lg:col-span-6"
        >
          <form onSubmit={handlePasswordChange} className="space-y-4">
            <PasswordInput
              label="New Password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new strong password"
            />
            <PasswordInput
              label="Confirm New Password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
            />
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button type="submit" variant="primary" size="sm" disabled={updatingPwd}>
                {updatingPwd ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <KeyRound className="size-3.5" />
                )}
                Update Password
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={sendingReset}
                onClick={handleSendResetEmail}
              >
                <Mail className="size-3.5" />
                {sendingReset ? "Sending..." : "Email Recovery Link"}
              </Button>
            </div>
          </form>
        </DashboardPanel>

        <DashboardPanel title="Session &amp; Account Security" className="lg:col-span-6">
          <div className="space-y-4 text-xs">
            <dl className="space-y-2.5">
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Signed-in Email</dt>
                <dd className="font-medium text-slate-900">{profile.email}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Account Status</dt>
                <dd>
                  <Badge variant="forest">{profile.account_status.replace("_", " ")}</Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Authentication Level</dt>
                <dd className="inline-flex items-center gap-1 font-medium text-[#126B45]">
                  <ShieldCheck className="size-3.5" />
                  {(sessionInfo?.aal ?? "aal1").toUpperCase()}
                </dd>
              </div>
            </dl>

            <div className="border-t border-slate-100 pt-4">
              <Button type="button" variant="destructive" size="sm" onClick={handleSignOut}>
                <LogOut className="size-3.5" />
                Sign Out of OoruNodi
              </Button>
            </div>
          </div>
        </DashboardPanel>
      </div>
    </div>
  );
}

export default function TouristSettingsPage() {
  return (
    <TouristGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Tourist Account", href: "/tourist" },
        { label: "Account & Security" },
      ]}
    >
      {(ctx) => <TouristSettingsContent {...ctx} />}
    </TouristGuardShell>
  );
}
