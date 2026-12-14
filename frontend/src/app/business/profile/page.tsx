"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, LogOut, Save, ShieldCheck } from "lucide-react";

import {
  BusinessGuardShell,
  type BusinessSessionContextValue,
} from "@/components/business/BusinessGuardShell";
import { ErrorState } from "@/components/common/ErrorState";
import { ProfilePhotoUploader } from "@/components/common/ProfilePhotoUploader";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { evaluatePasswordStrength, isValidPhone } from "@/lib/auth-validation";
import {
  triggerPasswordChangedNotification,
  updateMyProfile,
  updatePasswordAfterRecovery,
} from "@/services/auth.service";

function BusinessProfileContent({
  accessToken,
  profile,
  refreshProfile,
}: BusinessSessionContextValue) {
  const router = useRouter();
  const { signOut } = useAuth();
  const { toast } = useToast();

  const [fullName, setFullName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [saving, setSaving] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [updatingPwd, setUpdatingPwd] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (fullName.trim().length < 2) {
      setErrorMsg("Full name must be at least 2 characters.");
      return;
    }
    if (phone.trim() && !isValidPhone(phone.trim(), true)) {
      setErrorMsg("Mobile number must be 10–15 digits.");
      return;
    }
    setSaving(true);
    try {
      await updateMyProfile(accessToken, {
        full_name: fullName.trim(),
        phone: phone.trim() ? phone.trim().replace(/\s+/g, "") : null,
      });
      await refreshProfile();
      toast({
        title: "Profile updated",
        description: "Account details saved successfully.",
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update profile.");
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const strength = evaluatePasswordStrength(newPassword);
    if (!strength.isValid) {
      setErrorMsg(
        "Password must be at least 8 characters with uppercase, lowercase, number, and symbol."
      );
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
        description: "Your partner account password has been updated securely.",
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update password.");
    } finally {
      setUpdatingPwd(false);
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
        title="Account Settings"
        description="Manage your business owner identity, Cloudinary profile photograph, and account security."
        meta={<Badge variant="forest">{profile.account_status.replace("_", " ")}</Badge>}
      />

      {errorMsg && <ErrorState title="Account Settings Error" message={errorMsg} />}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-5">
          <ProfilePhotoUploader />

          <DashboardPanel
            title="Session & Sign Out"
            description="End your active Business Portal session safely"
          >
            <div className="space-y-3 text-xs">
              <div className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 p-3">
                <ShieldCheck className="size-4 text-[#126B45]" />
                <div>
                  <p className="font-semibold text-slate-900">Verified Partner Role</p>
                  <p className="text-[11px] text-slate-500">{profile.email}</p>
                </div>
              </div>
              <Button type="button" variant="destructive" size="sm" onClick={handleSignOut}>
                <LogOut className="size-3.5" />
                Sign Out
              </Button>
            </div>
          </DashboardPanel>
        </div>

        <div className="space-y-5 lg:col-span-7">
          <DashboardPanel
            title="Owner Account Details"
            description="Used as your verified operator contact across partner applications"
          >
            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="owner-email">Registered Email</Label>
                <Input id="owner-email" value={profile.email} disabled />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="owner-name">Full Name *</Label>
                <Input
                  id="owner-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="owner-phone">Mobile Number</Label>
                <Input
                  id="owner-phone"
                  placeholder="+919876543210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div className="pt-1">
                <Button type="submit" variant="primary" size="sm" disabled={saving}>
                  {saving ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Save className="size-3.5" />
                  )}
                  Save Changes
                </Button>
              </div>
            </form>
          </DashboardPanel>

          <DashboardPanel
            title="Change Password"
            description="Set a strong password with uppercase, lowercase, number, and symbol"
          >
            <form onSubmit={handlePasswordChange} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="owner-new-pwd">New Password</Label>
                <PasswordInput
                  id="owner-new-pwd"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="owner-confirm-pwd">Confirm Password</Label>
                <PasswordInput
                  id="owner-confirm-pwd"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                />
              </div>
              <Button type="submit" variant="secondary" size="sm" disabled={updatingPwd}>
                {updatingPwd ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <KeyRound className="size-3.5" />
                )}
                Update Password
              </Button>
            </form>
          </DashboardPanel>
        </div>
      </div>
    </div>
  );
}

export default function BusinessProfilePage() {
  return (
    <BusinessGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Business Portal", href: "/business" },
        { label: "Account Settings" },
      ]}
    >
      {(ctx) => <BusinessProfileContent {...ctx} />}
    </BusinessGuardShell>
  );
}
