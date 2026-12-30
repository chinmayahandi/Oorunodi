"use client";

import React, { useState } from "react";
import { Loader2, MapPin, Phone, Save, Upload } from "lucide-react";

import { DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { ErrorState } from "@/components/common/ErrorState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { isValidPhone } from "@/lib/auth-validation";
import { updateApprovedBusinessProfile } from "@/services/business.service";
import { uploadMediaAsset } from "@/services/storage.service";
import type { BusinessOwnerDetail } from "@/types/api";

interface BusinessPublicProfileEditorProps {
  accessToken: string;
  business: BusinessOwnerDetail;
  onSaved: (updated: BusinessOwnerDetail) => void;
}

export function BusinessPublicProfileEditor({
  accessToken,
  business,
  onSaved,
}: BusinessPublicProfileEditorProps) {
  const { toast } = useToast();

  const [description, setDescription] = useState(business.description ?? "");
  const [contactPhone, setContactPhone] = useState(business.contact_phone ?? "");
  const [alternatePhone, setAlternatePhone] = useState(business.alternate_phone ?? "");
  const [contactEmail, setContactEmail] = useState(business.contact_email ?? "");
  const [websiteUrl, setWebsiteUrl] = useState(business.website_url ?? "");
  const [addressLine1, setAddressLine1] = useState(business.location.address_line_1 ?? "");
  const [locality, setLocality] = useState(business.location.locality ?? "");
  const [postalCode, setPostalCode] = useState(business.location.postal_code ?? "");
  const [latitude, setLatitude] = useState(
    business.location.latitude !== null && business.location.latitude !== undefined
      ? String(business.location.latitude)
      : ""
  );
  const [longitude, setLongitude] = useState(
    business.location.longitude !== null && business.location.longitude !== undefined
      ? String(business.location.longitude)
      : ""
  );

  const [saving, setSaving] = useState(false);
  const [uploadingRole, setUploadingRole] = useState<"business_profile" | "business_cover" | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const logoImg =
    business.images.find((i) => i.image_role === "profile") ?? null;
  const coverImg = business.images.find((i) => i.image_role === "cover") ?? null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (contactPhone.trim() && !isValidPhone(contactPhone.trim(), true)) {
      setErrorMsg("Public contact phone must contain 10–15 digits.");
      return;
    }
    if (alternatePhone.trim() && !isValidPhone(alternatePhone.trim(), true)) {
      setErrorMsg("Alternate phone must contain 10–15 digits.");
      return;
    }
    if (postalCode.trim() && !/^[0-9]{6}$/.test(postalCode.trim())) {
      setErrorMsg("PIN code must be a valid 6-digit Karnataka postal code.");
      return;
    }

    const parsedLat = latitude.trim() ? Number(latitude) : null;
    const parsedLng = longitude.trim() ? Number(longitude) : null;

    setSaving(true);
    try {
      const res = await updateApprovedBusinessProfile(accessToken, business.id, {
        description: description.trim() || null,
        contact_phone: contactPhone.trim() ? contactPhone.trim().replace(/\s+/g, "") : null,
        alternate_phone: alternatePhone.trim() ? alternatePhone.trim().replace(/\s+/g, "") : null,
        contact_email: contactEmail.trim() || null,
        website_url: websiteUrl.trim() || null,
        address_line_1: addressLine1.trim() || null,
        locality: locality.trim() || null,
        postal_code: postalCode.trim() || null,
        latitude: parsedLat !== null && Number.isFinite(parsedLat) ? parsedLat : null,
        longitude: parsedLng !== null && Number.isFinite(parsedLng) ? parsedLng : null,
      });
      onSaved(res.data);
      toast({
        title: "Public business profile synchronized",
        description:
          "Your contact phone, description, and location changes are now live on public pages.",
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update business profile.");
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (
    file: File | undefined,
    scope: "business_profile" | "business_cover"
  ) => {
    if (!file) return;
    setErrorMsg(null);
    setUploadingRole(scope);
    try {
      await uploadMediaAsset(accessToken, {
        scope,
        file,
        businessId: business.id,
        altText: `${business.business_name} ${scope === "business_profile" ? "logo" : "cover"}`,
      });
      const res = await updateApprovedBusinessProfile(accessToken, business.id, {});
      onSaved(res.data);
      toast({
        title: scope === "business_profile" ? "Logo updated" : "Cover photo updated",
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Photo upload failed.");
    } finally {
      setUploadingRole(null);
    }
  };

  return (
    <DashboardPanel
      title="Public Profile, Contact Phone & Map Location"
      description="Changes save cleanly without revoking your verified status and sync directly to Call Now buttons and public listings."
    >
      <form onSubmit={handleSave} className="space-y-5">
        {errorMsg && <ErrorState title="Profile Update Error" message={errorMsg} />}

        {/* Business Logo & Cover Quick Uploaders */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E4DEC9] bg-[#FAF7F0] p-3">
            <div className="flex min-w-0 items-center gap-3">
              {logoImg ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={logoImg.secure_url}
                  alt={business.business_name}
                  className="size-12 shrink-0 rounded-xl border border-[#E4DEC9] object-cover"
                />
              ) : (
                <div className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-dashed border-[#C7C0AB] bg-white text-[10px] font-semibold text-[#5C7065]">
                  Logo
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#172B24]">Business Logo</p>
                <p className="text-[11px] text-[#5C7065]">Square JPEG/PNG/WebP</p>
              </div>
            </div>
            <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#D4DEC9] bg-white px-3 py-1.5 text-xs font-semibold text-[#064E3B] hover:bg-[#EEF5F1]">
              {uploadingRole === "business_profile" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Upload className="size-3.5" />
              )}
              Update
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={uploadingRole !== null}
                onChange={(e) => handlePhotoUpload(e.target.files?.[0], "business_profile")}
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E4DEC9] bg-[#FAF7F0] p-3">
            <div className="flex min-w-0 items-center gap-3">
              {coverImg ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={coverImg.secure_url}
                  alt={`${business.business_name} cover`}
                  className="h-12 w-16 shrink-0 rounded-xl border border-[#E4DEC9] object-cover"
                />
              ) : (
                <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded-xl border border-dashed border-[#C7C0AB] bg-white text-[10px] font-semibold text-[#5C7065]">
                  Cover
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#172B24]">Cover Photo</p>
                <p className="text-[11px] text-[#5C7065]">Wide property showcase</p>
              </div>
            </div>
            <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#D4DEC9] bg-white px-3 py-1.5 text-xs font-semibold text-[#064E3B] hover:bg-[#EEF5F1]">
              {uploadingRole === "business_cover" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Upload className="size-3.5" />
              )}
              Update
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={uploadingRole !== null}
                onChange={(e) => handlePhotoUpload(e.target.files?.[0], "business_cover")}
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="pub-biz-phone" className="inline-flex items-center gap-1.5 text-xs font-semibold">
              <Phone className="size-3.5 text-[#126B45]" />
              Public Contact Phone (Powers Call Now)
            </Label>
            <Input
              id="pub-biz-phone"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="+919876543210"
            />
          </div>
          <Input
            label="Alternate Phone (optional)"
            value={alternatePhone}
            onChange={(e) => setAlternatePhone(e.target.value)}
            placeholder="+919876543211"
          />
          <Input
            label="Public Contact Email"
            type="email"
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
          />
          <Input
            label="Website URL (optional)"
            value={websiteUrl}
            onChange={(e) => setWebsiteUrl(e.target.value)}
            placeholder="https://example.com"
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor="pub-biz-desc" className="text-xs font-semibold">
            Public Business Description
          </Label>
          <Textarea
            id="pub-biz-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe your hospitality standards, heritage highlights, and guest experience..."
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input
              label="Primary Street / Estate Address"
              value={addressLine1}
              onChange={(e) => setAddressLine1(e.target.value)}
            />
          </div>
          <Input
            label="Locality / Town"
            value={locality}
            onChange={(e) => setLocality(e.target.value)}
          />
          <Input
            label="PIN Code"
            value={postalCode}
            onChange={(e) => setPostalCode(e.target.value)}
          />
          <div className="space-y-1">
            <Label htmlFor="pub-biz-lat" className="inline-flex items-center gap-1 text-xs font-semibold">
              <MapPin className="size-3.5 text-[#126B45]" />
              Map Latitude
            </Label>
            <Input
              id="pub-biz-lat"
              type="number"
              step="0.0001"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              placeholder="e.g., 12.4250"
            />
          </div>
          <Input
            label="Map Longitude"
            type="number"
            step="0.0001"
            value={longitude}
            onChange={(e) => setLongitude(e.target.value)}
            placeholder="e.g., 75.7390"
          />
        </div>

        <div className="flex justify-end border-t border-[#EDE8D8] pt-4">
          <Button type="submit" disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Save &amp; Sync Public Profile
          </Button>
        </div>
      </form>
    </DashboardPanel>
  );
}
