"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";

import { ErrorState } from "@/components/common/ErrorState";
import { ProfilePhotoUploader } from "@/components/common/ProfilePhotoUploader";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import {
  TouristGuardShell,
  type TouristSessionContextValue,
} from "@/components/tourist/TouristGuardShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { isValidPhone } from "@/lib/auth-validation";
import {
  fetchTouristProfile,
  updateMyProfile,
  updateTouristProfile,
} from "@/services/auth.service";

function TouristProfileContent({
  accessToken,
  profile,
  refreshProfile,
}: TouristSessionContextValue) {
  const { toast } = useToast();

  const [fullName, setFullName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone ?? "");

  const [homeCity, setHomeCity] = useState("");
  const [homeState, setHomeState] = useState("");
  const [interestsCsv, setInterestsCsv] = useState("");
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [accessibilityNotes, setAccessibilityNotes] = useState("");

  const [loadingPrefs, setLoadingPrefs] = useState(true);
  const [savingAccount, setSavingAccount] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchTouristProfile(accessToken)
      .then((res) => {
        if (!active) return;
        const tp = res.data;
        setHomeCity(tp.home_city ?? "");
        setHomeState(tp.home_state ?? "");
        setInterestsCsv((tp.travel_interests ?? []).join(", "));
        setEmergencyName(tp.emergency_contact_name ?? "");
        setEmergencyPhone(tp.emergency_contact_phone ?? "");
        setAccessibilityNotes(tp.accessibility_notes ?? "");
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingPrefs(false);
      });
    return () => {
      active = false;
    };
  }, [accessToken]);

  const handleSaveAccount = async (e: React.FormEvent) => {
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
    setSavingAccount(true);
    try {
      await updateMyProfile(accessToken, {
        full_name: fullName.trim(),
        phone: phone.trim() ? phone.trim().replace(/\s+/g, "") : null,
      });
      await refreshProfile();
      toast({
        title: "Account updated",
        description: "Personal details saved.",
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update account details.");
    } finally {
      setSavingAccount(false);
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (emergencyPhone.trim() && !isValidPhone(emergencyPhone.trim(), true)) {
      setErrorMsg("Emergency contact phone must be 10–15 digits.");
      return;
    }
    const interests = interestsCsv
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);

    setSavingPrefs(true);
    try {
      await updateTouristProfile(accessToken, {
        home_city: homeCity.trim() || null,
        home_state: homeState.trim() || null,
        travel_interests: interests,
        emergency_contact_name: emergencyName.trim() || null,
        emergency_contact_phone: emergencyPhone.trim()
          ? emergencyPhone.trim().replace(/\s+/g, "")
          : null,
        accessibility_notes: accessibilityNotes.trim() || null,
      });
      toast({
        title: "Preferences saved",
        description: "Traveler profile preferences updated.",
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update travel preferences.");
    } finally {
      setSavingPrefs(false);
    }
  };

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Traveler Profile"
        description="Update your photo, contact details, and Karnataka travel preferences."
      />

      {errorMsg && <ErrorState title="Save Error" message={errorMsg} />}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-5">
          <ProfilePhotoUploader />

          <DashboardPanel title="Personal Information">
            <form onSubmit={handleSaveAccount} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="t-email">Email Address</Label>
                <Input id="t-email" value={profile.email} disabled />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="t-name">Full Name *</Label>
                <Input
                  id="t-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="t-phone">Mobile Number</Label>
                <Input
                  id="t-phone"
                  placeholder="+919876543210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <Button type="submit" variant="primary" size="sm" disabled={savingAccount}>
                {savingAccount ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Save className="size-3.5" />
                )}
                Save Personal Info
              </Button>
            </form>
          </DashboardPanel>
        </div>

        <DashboardPanel
          title="Travel Preferences &amp; Safety Contact"
          description="Optional details to tailor Karnataka recommendations and emergency assistance"
          className="lg:col-span-7"
        >
          {loadingPrefs ? (
            <div className="flex items-center gap-2 py-6 text-xs text-slate-500">
              <Loader2 className="size-4 animate-spin text-[#126B45]" />
              Loading travel preferences...
            </div>
          ) : (
            <form onSubmit={handleSavePreferences} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="t-city">Home City</Label>
                <Input
                  id="t-city"
                  placeholder="e.g., Bengaluru"
                  value={homeCity}
                  onChange={(e) => setHomeCity(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="t-state">Home State</Label>
                <Input
                  id="t-state"
                  placeholder="e.g., Karnataka"
                  value={homeState}
                  onChange={(e) => setHomeState(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="t-interests">Travel Interests (comma-separated)</Label>
                <Input
                  id="t-interests"
                  placeholder="Heritage temples, Coffee estates, Coastal treks, Local food"
                  value={interestsCsv}
                  onChange={(e) => setInterestsCsv(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="t-emg-name">Emergency Contact Name</Label>
                <Input
                  id="t-emg-name"
                  placeholder="Contact person"
                  value={emergencyName}
                  onChange={(e) => setEmergencyName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="t-emg-phone">Emergency Contact Phone</Label>
                <Input
                  id="t-emg-phone"
                  placeholder="+919876543210"
                  value={emergencyPhone}
                  onChange={(e) => setEmergencyPhone(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="t-access">Accessibility or Dietary Notes</Label>
                <Textarea
                  id="t-access"
                  rows={3}
                  placeholder="Optional accessibility requirements or preferences"
                  value={accessibilityNotes}
                  onChange={(e) => setAccessibilityNotes(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" variant="primary" size="sm" disabled={savingPrefs}>
                  {savingPrefs ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Save className="size-3.5" />
                  )}
                  Save Preferences
                </Button>
              </div>
            </form>
          )}
        </DashboardPanel>
      </div>
    </div>
  );
}

export default function TouristProfilePage() {
  return (
    <TouristGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Tourist Account", href: "/tourist" },
        { label: "Profile" },
      ]}
    >
      {(ctx) => <TouristProfileContent {...ctx} />}
    </TouristGuardShell>
  );
}
