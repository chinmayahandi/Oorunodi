"use client";

import React from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export interface DynamicCategoryFieldsProps {
  categorySlug: string;
  categoryName: string;
  details: Record<string, unknown>;
  onChange: (nextDetails: Record<string, unknown>) => void;
  disabled?: boolean;
}

function asString(val: unknown): string {
  return typeof val === "string" ? val : val == null ? "" : String(val);
}

function asNumberString(val: unknown): string {
  if (typeof val === "number" && Number.isFinite(val)) return String(val);
  return typeof val === "string" ? val : "";
}

function asCsvString(val: unknown): string {
  if (Array.isArray(val)) return val.map((v) => String(v)).join(", ");
  return typeof val === "string" ? val : "";
}

function parseCsvList(raw: string): string[] {
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseIntOrUndefined(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isNaN(parsed) ? undefined : parsed;
}

export function DynamicCategoryFields({
  categorySlug,
  categoryName,
  details,
  onChange,
  disabled = false,
}: DynamicCategoryFieldsProps) {
  const setField = (key: string, value: unknown) => {
    onChange({ ...details, [key]: value });
  };

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-cream/45 p-4 sm:p-5">
      <div className="border-b border-border/70 pb-2.5">
        <h4 className="text-sm font-bold text-ink">{categoryName} Details</h4>
        <p className="text-xs text-secondary-ink">
          Provide verified operational details specific to {categoryName.toLowerCase()}.
        </p>
      </div>

      {categorySlug === "accommodation" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="acc-type">Property Type *</Label>
            <Input
              id="acc-type"
              disabled={disabled}
              placeholder="e.g., Heritage Homestay, Eco-Lodge, Boutique Stay"
              value={asString(details.property_type)}
              onChange={(e) => setField("property_type", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="acc-rooms">Total Rooms / Cottages *</Label>
            <Input
              id="acc-rooms"
              type="number"
              min={1}
              disabled={disabled}
              placeholder="e.g., 6"
              value={asNumberString(details.room_count)}
              onChange={(e) => setField("room_count", parseIntOrUndefined(e.target.value))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="acc-guests">Maximum Guest Capacity *</Label>
            <Input
              id="acc-guests"
              type="number"
              min={1}
              disabled={disabled}
              placeholder="e.g., 18"
              value={asNumberString(details.guest_capacity)}
              onChange={(e) => setField("guest_capacity", parseIntOrUndefined(e.target.value))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="acc-facilities">Facilities (comma-separated) *</Label>
            <Input
              id="acc-facilities"
              disabled={disabled}
              placeholder="Wi-Fi, Parking, Hot Water, Malnad Breakfast"
              value={asCsvString(details.facilities)}
              onChange={(e) => setField("facilities", parseCsvList(e.target.value))}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="acc-notes">Check-in / Property Notes (optional)</Label>
            <Textarea
              id="acc-notes"
              rows={2}
              disabled={disabled}
              placeholder="Standard check-in hours or estate access notes"
              value={asString(details.check_in_notes)}
              onChange={(e) => setField("check_in_notes", e.target.value)}
            />
          </div>
        </div>
      )}

      {categorySlug === "tourist-guides" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="guide-exp">Years of Experience *</Label>
            <Input
              id="guide-exp"
              type="number"
              min={0}
              disabled={disabled}
              placeholder="e.g., 5"
              value={asNumberString(details.years_experience)}
              onChange={(e) => setField("years_experience", parseIntOrUndefined(e.target.value))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="guide-langs">Languages Spoken (comma-separated) *</Label>
            <Input
              id="guide-langs"
              disabled={disabled}
              placeholder="English, Kannada, Hindi"
              value={asCsvString(details.languages)}
              onChange={(e) => setField("languages", parseCsvList(e.target.value))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="guide-spec">Specialization *</Label>
            <Input
              id="guide-spec"
              disabled={disabled}
              placeholder="e.g., Vijayanagara Heritage Architecture, Western Ghats Birding"
              value={asString(details.specialization)}
              onChange={(e) => setField("specialization", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="guide-locs">Operating Locations (comma-separated) *</Label>
            <Input
              id="guide-locs"
              disabled={disabled}
              placeholder="Hampi, Anegundi, Badami"
              value={asCsvString(details.operating_locations)}
              onChange={(e) => setField("operating_locations", parseCsvList(e.target.value))}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="guide-cred">Guide Licence / Credential Reference (optional)</Label>
            <Input
              id="guide-cred"
              disabled={disabled}
              placeholder="Department of Tourism or regional guide badge number if applicable"
              value={asString(details.credential_reference)}
              onChange={(e) => setField("credential_reference", e.target.value)}
            />
          </div>
        </div>
      )}

      {categorySlug === "cultural-activities" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="cult-type">Activity / Art Form Type *</Label>
            <Input
              id="cult-type"
              disabled={disabled}
              placeholder="e.g., Yakshagana Demonstration, Heritage Storytelling"
              value={asString(details.activity_type)}
              onChange={(e) => setField("activity_type", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cult-org">Organization / Troupe Name *</Label>
            <Input
              id="cult-org"
              disabled={disabled}
              placeholder="Registered cultural troupe or academy name"
              value={asString(details.organization_name)}
              onChange={(e) => setField("organization_name", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cult-exp">Years Active *</Label>
            <Input
              id="cult-exp"
              type="number"
              min={0}
              disabled={disabled}
              placeholder="e.g., 10"
              value={asNumberString(details.years_experience)}
              onChange={(e) => setField("years_experience", parseIntOrUndefined(e.target.value))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cult-cap">Participant Capacity *</Label>
            <Input
              id="cult-cap"
              type="number"
              min={1}
              disabled={disabled}
              placeholder="e.g., 40"
              value={asNumberString(details.participant_capacity)}
              onChange={(e) =>
                setField("participant_capacity", parseIntOrUndefined(e.target.value))
              }
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="cult-notes">Session Schedule Notes (optional)</Label>
            <Input
              id="cult-notes"
              disabled={disabled}
              placeholder="Typical session duration or seasonal notes"
              value={asString(details.session_duration_notes)}
              onChange={(e) => setField("session_duration_notes", e.target.value)}
            />
          </div>
        </div>
      )}

      {categorySlug === "local-food" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="food-cuisines">Regional Cuisines (comma-separated) *</Label>
            <Input
              id="food-cuisines"
              disabled={disabled}
              placeholder="Udupi Vegetarian, Kundapura Coastal, Malnad"
              value={asCsvString(details.cuisines)}
              onChange={(e) => setField("cuisines", parseCsvList(e.target.value))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="food-type">Food Business Type *</Label>
            <Input
              id="food-type"
              disabled={disabled}
              placeholder="e.g., Traditional Restaurant, Home Dining Kitchen, Cafe"
              value={asString(details.business_type)}
              onChange={(e) => setField("business_type", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="food-cap">Dining Capacity *</Label>
            <Input
              id="food-cap"
              type="number"
              min={1}
              disabled={disabled}
              placeholder="e.g., 36"
              value={asNumberString(details.dining_capacity)}
              onChange={(e) => setField("dining_capacity", parseIntOrUndefined(e.target.value))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="food-lic">FSSAI / Food Licence Reference (optional)</Label>
            <Input
              id="food-lic"
              disabled={disabled}
              placeholder="FSSAI registration or licence number"
              value={asString(details.food_licence_reference)}
              onChange={(e) => setField("food_licence_reference", e.target.value)}
            />
          </div>
        </div>
      )}

      {categorySlug === "adventure-tourism" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="adv-acts">Activities Offered (comma-separated) *</Label>
            <Input
              id="adv-acts"
              disabled={disabled}
              placeholder="Guided Trekking, Whitewater Rafting, Kayaking"
              value={asCsvString(details.activities)}
              onChange={(e) => setField("activities", parseCsvList(e.target.value))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="adv-exp">Years of Experience *</Label>
            <Input
              id="adv-exp"
              type="number"
              min={0}
              disabled={disabled}
              placeholder="e.g., 7"
              value={asNumberString(details.years_experience)}
              onChange={(e) => setField("years_experience", parseIntOrUndefined(e.target.value))}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="adv-safety">Safety Arrangements &amp; Certified Gear *</Label>
            <Textarea
              id="adv-safety"
              rows={2}
              disabled={disabled}
              placeholder="Describe certified lifejackets, trained guides, first-aid kits, and emergency protocol"
              value={asString(details.safety_arrangements)}
              onChange={(e) => setField("safety_arrangements", e.target.value)}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="adv-permit">Applicable Permit Reference (optional)</Label>
            <Input
              id="adv-permit"
              disabled={disabled}
              placeholder="Forest / tourism safety permit number if applicable"
              value={asString(details.permit_reference)}
              onChange={(e) => setField("permit_reference", e.target.value)}
            />
          </div>
        </div>
      )}

      {categorySlug === "transportation" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="tr-vehicles">Vehicle Types (comma-separated) *</Label>
            <Input
              id="tr-vehicles"
              disabled={disabled}
              placeholder="Sedan, Innova SUV, 12-Seater Tempo Traveller"
              value={asCsvString(details.vehicle_types)}
              onChange={(e) => setField("vehicle_types", parseCsvList(e.target.value))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tr-fleet">Fleet Size *</Label>
            <Input
              id="tr-fleet"
              type="number"
              min={1}
              disabled={disabled}
              placeholder="e.g., 4"
              value={asNumberString(details.fleet_size)}
              onChange={(e) => setField("fleet_size", parseIntOrUndefined(e.target.value))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tr-areas">Service Areas (comma-separated) *</Label>
            <Input
              id="tr-areas"
              disabled={disabled}
              placeholder="Mysuru, Kodagu, Chikkamagaluru"
              value={asCsvString(details.service_areas)}
              onChange={(e) => setField("service_areas", parseCsvList(e.target.value))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tr-permit">Commercial Permit Reference (optional)</Label>
            <Input
              id="tr-permit"
              disabled={disabled}
              placeholder="Karnataka tourist permit or RTO reference"
              value={asString(details.permit_reference)}
              onChange={(e) => setField("permit_reference", e.target.value)}
            />
          </div>
        </div>
      )}

      {categorySlug === "handicrafts" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="hc-type">Primary Craft Tradition *</Label>
            <Input
              id="hc-type"
              disabled={disabled}
              placeholder="e.g., Channapatna Lacquerware, Bidriware, Ilkal Weaving"
              value={asString(details.craft_type)}
              onChange={(e) => setField("craft_type", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="hc-exp">Artisan / Workshop Years *</Label>
            <Input
              id="hc-exp"
              type="number"
              min={0}
              disabled={disabled}
              placeholder="e.g., 15"
              value={asNumberString(details.years_experience)}
              onChange={(e) => setField("years_experience", parseIntOrUndefined(e.target.value))}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="hc-prods">Product Categories (comma-separated) *</Label>
            <Input
              id="hc-prods"
              disabled={disabled}
              placeholder="Wooden Toys, Home Decor, Handloom Sarees"
              value={asCsvString(details.product_categories)}
              onChange={(e) => setField("product_categories", parseCsvList(e.target.value))}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="hc-workshop">Workshop &amp; Visitor Demonstration Details *</Label>
            <Textarea
              id="hc-workshop"
              rows={2}
              disabled={disabled}
              placeholder="Describe artisan workshop visits, live demonstrations, and accessibility"
              value={asString(details.workshop_details)}
              onChange={(e) => setField("workshop_details", e.target.value)}
            />
          </div>
        </div>
      )}

      {categorySlug === "rural-tourism" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="rt-type">Rural Experience Type *</Label>
            <Input
              id="rt-type"
              disabled={disabled}
              placeholder="e.g., Coffee Estate Trail, Organic Farm Visit, Village Craft Walk"
              value={asString(details.experience_type)}
              onChange={(e) => setField("experience_type", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rt-cap">Daily Visitor Capacity *</Label>
            <Input
              id="rt-cap"
              type="number"
              min={1}
              disabled={disabled}
              placeholder="e.g., 25"
              value={asNumberString(details.visitor_capacity)}
              onChange={(e) => setField("visitor_capacity", parseIntOrUndefined(e.target.value))}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="rt-prop">Property &amp; Farm Details *</Label>
            <Textarea
              id="rt-prop"
              rows={2}
              disabled={disabled}
              placeholder="Describe the estate, crops, village setting, and visitor activities"
              value={asString(details.property_details)}
              onChange={(e) => setField("property_details", e.target.value)}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="rt-fac">Visitor Facilities (comma-separated) *</Label>
            <Input
              id="rt-fac"
              disabled={disabled}
              placeholder="Restrooms, Drinking Water, Parking, Guided Walk"
              value={asCsvString(details.facilities)}
              onChange={(e) => setField("facilities", parseCsvList(e.target.value))}
            />
          </div>
        </div>
      )}
    </div>
  );
}
