"use client";

import { useEffect, useState } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export interface CategoryServiceFieldsProps {
  categorySlug: string;
  details: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  disabled?: boolean;
}

function asStr(v: unknown): string {
  return v === null || v === undefined ? "" : String(v);
}

function asNum(v: unknown): string {
  return v === null || v === undefined ? "" : String(v);
}

function asCsv(v: unknown): string {
  return Array.isArray(v) ? v.join(", ") : asStr(v);
}

function splitCsv(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function sameList(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((val, i) => val === b[i]);
}

function CsvInput({
  label,
  placeholder,
  value,
  onChangeValues,
  disabled,
}: {
  label: string;
  placeholder?: string;
  value: unknown;
  onChangeValues: (next: string[]) => void;
  disabled?: boolean;
}) {
  const [text, setText] = useState<string>(() => asCsv(value));

  useEffect(() => {
    const incoming = Array.isArray(value) ? value.map((v) => String(v).trim()).filter(Boolean) : splitCsv(asStr(value));
    const current = splitCsv(text);
    if (!sameList(incoming, current)) {
      setText(incoming.join(", "));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <Input
      label={label}
      placeholder={placeholder}
      value={text}
      onChange={(e) => {
        const nextText = e.target.value;
        setText(nextText);
        onChangeValues(splitCsv(nextText));
      }}
      disabled={disabled}
    />
  );
}

export function CategoryServiceFields({
  categorySlug,
  details,
  onChange,
  disabled = false,
}: CategoryServiceFieldsProps) {
  const setField = (key: string, value: unknown) => {
    onChange({ ...details, [key]: value });
  };

  const setInt = (key: string, raw: string) => {
    setField(key, raw === "" ? undefined : Math.max(0, Number.parseInt(raw, 10) || 0));
  };

  if (categorySlug === "accommodation") {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Accommodation / Room Type *"
          placeholder="e.g., Heritage Estate Cottage, Deluxe Room"
          value={asStr(details.stay_type)}
          onChange={(e) => setField("stay_type", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Bed Type *"
          placeholder="e.g., King Bed, Twin Beds"
          value={asStr(details.bed_type)}
          onChange={(e) => setField("bed_type", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Available Rooms *"
          type="number"
          min={0}
          value={asNum(details.available_rooms)}
          onChange={(e) => setInt("available_rooms", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Max Guests per Room *"
          type="number"
          min={1}
          value={asNum(details.max_guests)}
          onChange={(e) => setInt("max_guests", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Bedrooms"
          type="number"
          min={0}
          value={asNum(details.bedrooms ?? 1)}
          onChange={(e) => setInt("bedrooms", e.target.value)}
          disabled={disabled}
        />
        <CsvInput
          label="Facilities (comma-separated)"
          placeholder="Wi-Fi, Hot Water, Parking, Balcony"
          value={details.facilities}
          onChangeValues={(vals) => setField("facilities", vals)}
          disabled={disabled}
        />
        <Input
          label="Check-in Time (HH:MM)"
          type="time"
          value={asStr(details.check_in_time)}
          onChange={(e) => setField("check_in_time", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Check-out Time (HH:MM)"
          type="time"
          value={asStr(details.check_out_time)}
          onChange={(e) => setField("check_out_time", e.target.value)}
          disabled={disabled}
        />
        <div className="sm:col-span-2">
          <Label className="mb-1.5 block text-xs">House Rules</Label>
          <Textarea
            rows={2}
            placeholder="Quiet hours after 10 PM, valid government ID required at check-in..."
            value={asStr(details.house_rules)}
            onChange={(e) => setField("house_rules", e.target.value)}
            disabled={disabled}
          />
        </div>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 sm:col-span-2">
          <input
            type="checkbox"
            checked={Boolean(details.breakfast_included)}
            onChange={(e) => setField("breakfast_included", e.target.checked)}
            disabled={disabled}
          />
          Complimentary local breakfast included
        </label>
      </div>
    );
  }

  if (categorySlug === "tourist-guides") {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <CsvInput
          label="Guide Languages (comma-separated) *"
          placeholder="English, Kannada, Hindi"
          value={details.languages_spoken}
          onChangeValues={(vals) => setField("languages_spoken", vals)}
          disabled={disabled}
        />
        <Input
          label="Years of Experience *"
          type="number"
          min={0}
          value={asNum(details.years_experience)}
          onChange={(e) => setInt("years_experience", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Specialization *"
          placeholder="e.g., Vijayanagara Heritage Architecture"
          value={asStr(details.specialization)}
          onChange={(e) => setField("specialization", e.target.value)}
          disabled={disabled}
        />
        <CsvInput
          label="Destinations Covered (comma-separated) *"
          placeholder="Vittala Temple, Virupaksha Temple, Royal Enclosure"
          value={details.destinations_covered}
          onChangeValues={(vals) => setField("destinations_covered", vals)}
          disabled={disabled}
        />
        <Input
          label="Tour Duration (Hours) *"
          type="number"
          min={1}
          value={asNum(details.tour_duration_hours)}
          onChange={(e) => setInt("tour_duration_hours", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Max Group Size *"
          type="number"
          min={1}
          value={asNum(details.max_group_size)}
          onChange={(e) => setInt("max_group_size", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Meeting Location *"
          placeholder="e.g., Virupaksha Gopuram Main Entrance"
          value={asStr(details.meeting_location)}
          onChange={(e) => setField("meeting_location", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Credential / Licence Reference"
          placeholder="Optional badge or guide credential ID"
          value={asStr(details.certification_ref)}
          onChange={(e) => setField("certification_ref", e.target.value)}
          disabled={disabled}
        />
      </div>
    );
  }

  if (categorySlug === "cultural-activities") {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Activity / Performance Type *"
          placeholder="e.g., Yakshagana Bayalata, Dollu Kunitha Workshop"
          value={asStr(details.art_form)}
          onChange={(e) => setField("art_form", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Venue *"
          placeholder="e.g., Karavali Kalakshetra Courtyard"
          value={asStr(details.venue_name)}
          onChange={(e) => setField("venue_name", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Duration (Minutes) *"
          type="number"
          min={15}
          value={asNum(details.duration_minutes)}
          onChange={(e) => setInt("duration_minutes", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Session Timing *"
          placeholder="e.g., 6:30 PM – 8:30 PM"
          value={asStr(details.session_timing)}
          onChange={(e) => setField("session_timing", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Participant Capacity *"
          type="number"
          min={1}
          value={asNum(details.participant_capacity)}
          onChange={(e) => setInt("participant_capacity", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Age Restrictions"
          placeholder="e.g., All ages welcome / 8+ years"
          value={asStr(details.age_restriction)}
          onChange={(e) => setField("age_restriction", e.target.value)}
          disabled={disabled}
        />
        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 sm:col-span-2">
          <input
            type="checkbox"
            checked={details.indoor_venue !== false}
            onChange={(e) => setField("indoor_venue", e.target.checked)}
            disabled={disabled}
          />
          Covered / Indoor venue (weather protected)
        </label>
      </div>
    );
  }

  if (categorySlug === "local-food") {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Cuisine Style *"
          placeholder="e.g., Authentic Kodava, North Karnataka Jolada Rotti"
          value={asStr(details.cuisine_style)}
          onChange={(e) => setField("cuisine_style", e.target.value)}
          disabled={disabled}
        />
        <CsvInput
          label="Meal Types (comma-separated) *"
          placeholder="Breakfast, Lunch, Dinner, Snacks"
          value={details.meal_types}
          onChangeValues={(vals) => setField("meal_types", vals)}
          disabled={disabled}
        />
        <CsvInput
          label="Menu Items (comma-separated) *"
          placeholder="Pandi Curry, Akki Rotti, Bamboo Shoot Curry"
          value={details.menu_items}
          onChangeValues={(vals) => setField("menu_items", vals)}
          disabled={disabled}
        />
        <CsvInput
          label="Veg / Non-Veg Options *"
          placeholder="Vegetarian, Non-Vegetarian"
          value={details.veg_nonveg_options}
          onChangeValues={(vals) => setField("veg_nonveg_options", vals)}
          disabled={disabled}
        />
        <CsvInput
          label="Dietary Options (comma-separated)"
          placeholder="Jain, Gluten-Free, Vegan"
          value={details.dietary_options}
          onChangeValues={(vals) => setField("dietary_options", vals)}
          disabled={disabled}
        />
        <Input
          label="Serving / Seating Capacity *"
          type="number"
          min={1}
          value={asNum(details.seating_capacity)}
          onChange={(e) => setInt("seating_capacity", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Available Meal Timings *"
          placeholder="e.g., 12:30 PM – 3:30 PM & 7:30 PM – 10:00 PM"
          value={asStr(details.meal_timings)}
          onChange={(e) => setField("meal_timings", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Allergen Information"
          placeholder="e.g., Contains peanuts, dairy, or coconut"
          value={asStr(details.allergen_info)}
          onChange={(e) => setField("allergen_info", e.target.value)}
          disabled={disabled}
        />
        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 sm:col-span-2">
          <input
            type="checkbox"
            checked={Boolean(details.fssai_declared)}
            onChange={(e) => setField("fssai_declared", e.target.checked)}
            disabled={disabled}
          />
          Valid FSSAI registration / food hygiene compliance held
        </label>
      </div>
    );
  }

  if (categorySlug === "adventure-tourism") {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Adventure Activity Type *"
          placeholder="e.g., Guided Forest Trek, River Kayaking"
          value={asStr(details.activity_type)}
          onChange={(e) => setField("activity_type", e.target.value)}
          disabled={disabled}
        />
        <div className="flex flex-col gap-1.5">
          <Label className="text-sm font-semibold text-ink">Difficulty Level *</Label>
          <select
            value={asStr(details.difficulty_level || "moderate")}
            onChange={(e) => setField("difficulty_level", e.target.value)}
            disabled={disabled}
            className="h-10 rounded-xl border border-input bg-white px-3 text-sm text-ink"
          >
            <option value="easy">Easy</option>
            <option value="moderate">Moderate</option>
            <option value="challenging">Challenging</option>
          </select>
        </div>
        <Input
          label="Duration (Minutes) *"
          type="number"
          min={15}
          value={asNum(details.duration_minutes)}
          onChange={(e) => setInt("duration_minutes", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Participant Capacity *"
          type="number"
          min={1}
          value={asNum(details.participant_capacity)}
          onChange={(e) => setInt("participant_capacity", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Minimum Age (Years) *"
          type="number"
          min={0}
          value={asNum(details.min_age_years ?? 12)}
          onChange={(e) => setInt("min_age_years", e.target.value)}
          disabled={disabled}
        />
        <CsvInput
          label="Equipment Provided (comma-separated)"
          placeholder="Helmet, Lifejacket, Trekking Poles, First-Aid"
          value={details.equipment_provided}
          onChangeValues={(vals) => setField("equipment_provided", vals)}
          disabled={disabled}
        />
        <Input
          label="Fitness Requirements"
          placeholder="Moderate stamina; 6 km uphill trail readiness"
          value={asStr(details.fitness_requirements)}
          onChange={(e) => setField("fitness_requirements", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Verified Credentials / Permits"
          placeholder="e.g., Certified Mountaineering Instructor / Permit No."
          value={asStr(details.verified_credentials)}
          onChange={(e) => setField("verified_credentials", e.target.value)}
          disabled={disabled}
        />
        <div className="sm:col-span-2">
          <Label className="mb-1.5 block text-xs">Safety Instructions *</Label>
          <Textarea
            rows={2}
            placeholder="Mandatory safety briefing, closed footwear, stay with guide..."
            value={asStr(details.safety_instructions)}
            onChange={(e) => setField("safety_instructions", e.target.value)}
            disabled={disabled}
          />
        </div>
      </div>
    );
  }

  if (categorySlug === "transportation") {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Vehicle Type *"
          placeholder="e.g., Toyota Innova Crysta, 12-Seater Tempo Traveller"
          value={asStr(details.vehicle_type)}
          onChange={(e) => setField("vehicle_type", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Seating Capacity *"
          type="number"
          min={1}
          value={asNum(details.passenger_capacity)}
          onChange={(e) => setInt("passenger_capacity", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Available Vehicles *"
          type="number"
          min={0}
          value={asNum(details.available_vehicles)}
          onChange={(e) => setInt("available_vehicles", e.target.value)}
          disabled={disabled}
        />
        <CsvInput
          label="Service Areas (comma-separated) *"
          placeholder="Kodagu, Mysuru, Bengaluru"
          value={details.service_areas}
          onChangeValues={(vals) => setField("service_areas", vals)}
          disabled={disabled}
        />
        <Input
          label="Pickup & Drop-off Options *"
          placeholder="Hotel pickup, Mysuru Station / Airport transfer"
          value={asStr(details.pickup_dropoff_options)}
          onChange={(e) => setField("pickup_dropoff_options", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Service Duration *"
          placeholder="e.g., 8 Hours / 80 km Full-Day Package"
          value={asStr(details.service_duration)}
          onChange={(e) => setField("service_duration", e.target.value)}
          disabled={disabled}
        />
        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 sm:col-span-2">
          <input
            type="checkbox"
            checked={details.air_conditioned !== false}
            onChange={(e) => setField("air_conditioned", e.target.checked)}
            disabled={disabled}
          />
          Air-conditioned vehicle
        </label>
      </div>
    );
  }

  if (categorySlug === "handicrafts") {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Product Name *"
          placeholder="e.g., Channapatna Wooden Chess Set"
          value={asStr(details.product_name)}
          onChange={(e) => setField("product_name", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Craft Type *"
          placeholder="e.g., Channapatna Lacquerware, Bidriware, Ilkal Handloom"
          value={asStr(details.craft_tradition)}
          onChange={(e) => setField("craft_tradition", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Material *"
          placeholder="e.g., Ivory Wood & Vegetable Dyes"
          value={asStr(details.material)}
          onChange={(e) => setField("material", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Dimensions *"
          placeholder="e.g., 30cm x 30cm x 5cm"
          value={asStr(details.dimensions)}
          onChange={(e) => setField("dimensions", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Available Quantity (Stock) *"
          type="number"
          min={0}
          value={asNum(details.available_quantity)}
          onChange={(e) => setInt("available_quantity", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Preparation Time (Days)"
          type="number"
          min={0}
          value={asNum(details.preparation_time_days ?? 0)}
          onChange={(e) => setInt("preparation_time_days", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Origin Region *"
          placeholder="e.g., Channapatna, Ramanagara"
          value={asStr(details.origin_region || "Karnataka")}
          onChange={(e) => setField("origin_region", e.target.value)}
          disabled={disabled}
        />
        <Input
          label="Customization Options"
          placeholder="Custom engraving or gift packaging available"
          value={asStr(details.customization_options)}
          onChange={(e) => setField("customization_options", e.target.value)}
          disabled={disabled}
        />
        <div className="flex flex-wrap gap-4 sm:col-span-2">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={Boolean(details.gi_tagged)}
              onChange={(e) => setField("gi_tagged", e.target.checked)}
              disabled={disabled}
            />
            GI-Tagged Karnataka Craft
          </label>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={Boolean(details.workshop_available)}
              onChange={(e) => setField("workshop_available", e.target.checked)}
              disabled={disabled}
            />
            Live artisan workshop demo available
          </label>
        </div>
      </div>
    );
  }

  // rural-tourism
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Input
        label="Rural Experience Type *"
        placeholder="e.g., Shade-Grown Coffee Farm Walk, Pottery Village Day"
        value={asStr(details.experience_type)}
        onChange={(e) => setField("experience_type", e.target.value)}
        disabled={disabled}
      />
      <Input
        label="Village & Location *"
        placeholder="e.g., Suntikoppa Village, Kodagu"
        value={asStr(details.village_location)}
        onChange={(e) => setField("village_location", e.target.value)}
        disabled={disabled}
      />
      <CsvInput
        label="Included Activities (comma-separated) *"
        placeholder="Estate Walk, Bullock Cart Ride, Farm Lunch"
        value={details.included_activities}
        onChangeValues={(vals) => setField("included_activities", vals)}
        disabled={disabled}
      />
      <Input
        label="Duration (Hours) *"
        type="number"
        min={1}
        value={asNum(details.duration_hours)}
        onChange={(e) => setInt("duration_hours", e.target.value)}
        disabled={disabled}
      />
      <Input
        label="Visitor Capacity *"
        type="number"
        min={1}
        value={asNum(details.visitor_capacity)}
        onChange={(e) => setInt("visitor_capacity", e.target.value)}
        disabled={disabled}
      />
      <Input
        label="Available Dates & Timings *"
        placeholder="e.g., Morning 9:00 AM – 12:30 PM & Afternoon 3:00 PM"
        value={asStr(details.available_timings)}
        onChange={(e) => setField("available_timings", e.target.value)}
        disabled={disabled}
      />
      <CsvInput
        label="Facilities (comma-separated)"
        placeholder="Clean Restrooms, Parking, Drinking Water"
        value={details.facilities}
        onChangeValues={(vals) => setField("facilities", vals)}
        disabled={disabled}
      />
      <Input
        label="Host / Farm Name"
        placeholder="Optional village host name"
        value={asStr(details.village_host_name)}
        onChange={(e) => setField("village_host_name", e.target.value)}
        disabled={disabled}
      />
      <label className="flex items-center gap-2 text-xs font-medium text-slate-700 sm:col-span-2">
        <input
          type="checkbox"
          checked={Boolean(details.meals_included)}
          onChange={(e) => setField("meals_included", e.target.checked)}
          disabled={disabled}
        />
        Traditional village refreshments or meal included
      </label>
    </div>
  );
}
