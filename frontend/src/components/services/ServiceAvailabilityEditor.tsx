"use client";

import { CalendarOff, Clock, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AVAILABILITY_MODE_LABELS,
  CATEGORY_DEFAULT_AVAILABILITY_MODE,
  WEEKDAY_OPTIONS,
  type ServiceAvailabilityPayload,
} from "@/services/service-management.service";
import type { AvailabilityMode } from "@/types/api";

export interface ServiceAvailabilityEditorProps {
  categorySlug: string;
  availability: ServiceAvailabilityPayload;
  onChange: (next: ServiceAvailabilityPayload) => void;
  disabled?: boolean;
}

export function ServiceAvailabilityEditor({
  categorySlug,
  availability,
  onChange,
  disabled = false,
}: ServiceAvailabilityEditorProps) {
  const activeMode =
    availability.availability_mode ?? CATEGORY_DEFAULT_AVAILABILITY_MODE[categorySlug] ?? "scheduled_sessions";

  const toggleWeekday = (day: number) => {
    const exists = availability.available_weekdays.includes(day);
    const nextDays = exists
      ? availability.available_weekdays.filter((d) => d !== day)
      : [...availability.available_weekdays, day].sort((a, b) => a - b);
    onChange({ ...availability, available_weekdays: nextDays });
  };

  const addSlot = () => {
    onChange({
      ...availability,
      time_slots: [
        ...availability.time_slots,
        {
          slot_label: `Session ${availability.time_slots.length + 1}`,
          start_time: "09:00",
          end_time: "12:00",
          capacity: Math.max(1, availability.default_capacity || 1),
        },
      ],
    });
  };

  const updateSlot = (idx: number, patch: Partial<ServiceAvailabilityPayload["time_slots"][number]>) => {
    onChange({
      ...availability,
      time_slots: availability.time_slots.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    });
  };

  const removeSlot = (idx: number) => {
    onChange({
      ...availability,
      time_slots: availability.time_slots.filter((_, i) => i !== idx),
    });
  };

  const addDateOverride = (blocked: boolean) => {
    const today = new Date().toISOString().slice(0, 10);
    onChange({
      ...availability,
      date_overrides: [
        ...availability.date_overrides,
        {
          available_date: today,
          total_capacity: blocked ? 0 : Math.max(1, availability.default_capacity || 1),
          is_blocked: blocked,
          notes: blocked ? "Blocked / Closed" : "Custom date capacity",
        },
      ],
    });
  };

  const updateDateOverride = (
    idx: number,
    patch: Partial<ServiceAvailabilityPayload["date_overrides"][number]>
  ) => {
    onChange({
      ...availability,
      date_overrides: availability.date_overrides.map((d, i) =>
        i === idx ? { ...d, ...patch } : d
      ),
    });
  };

  const removeDateOverride = (idx: number) => {
    onChange({
      ...availability,
      date_overrides: availability.date_overrides.filter((_, i) => i !== idx),
    });
  };

  const capacityLabel =
    activeMode === "room_inventory"
      ? "Available Rooms (Default Inventory) *"
      : activeMode === "vehicle_inventory"
        ? "Available Vehicles *"
        : activeMode === "product_stock"
          ? "Available Product Stock *"
          : "Maximum Capacity per Session / Day *";

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label className="text-sm font-semibold text-ink">
            Availability Model (IST · Asia/Kolkata)
          </Label>
          <select
            value={activeMode}
            onChange={(e) =>
              onChange({ ...availability, availability_mode: e.target.value as AvailabilityMode })
            }
            disabled={disabled}
            className="h-10 rounded-xl border border-input bg-white px-3 text-sm text-ink"
          >
            {Object.entries(AVAILABILITY_MODE_LABELS).map(([mode, lbl]) => (
              <option key={mode} value={mode}>
                {lbl}
              </option>
            ))}
          </select>
        </div>

        <Input
          label={capacityLabel}
          type="number"
          min={0}
          value={String(availability.default_capacity)}
          onChange={(e) =>
            onChange({
              ...availability,
              default_capacity: Math.max(0, Number.parseInt(e.target.value, 10) || 0),
            })
          }
          disabled={disabled}
        />

        <div className="grid grid-cols-2 gap-2">
          <Input
            label="Opens (IST)"
            type="time"
            value={availability.operating_start_time ?? "08:00"}
            onChange={(e) => onChange({ ...availability, operating_start_time: e.target.value })}
            disabled={disabled}
          />
          <Input
            label="Closes (IST)"
            type="time"
            value={availability.operating_end_time ?? "20:00"}
            onChange={(e) => onChange({ ...availability, operating_end_time: e.target.value })}
            disabled={disabled}
          />
        </div>
      </div>

      {/* Weekdays */}
      <div className="space-y-2">
        <Label className="text-xs font-semibold text-slate-700">Available Weekdays</Label>
        <div className="flex flex-wrap gap-2">
          {WEEKDAY_OPTIONS.map((wd) => {
            const active = availability.available_weekdays.includes(wd.value);
            return (
              <button
                key={wd.value}
                type="button"
                onClick={() => toggleWeekday(wd.value)}
                disabled={disabled}
                className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-[#126B45] bg-[#126B45] text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {wd.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Temporary Pause */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-800">
          <input
            type="checkbox"
            checked={availability.is_temporarily_unavailable}
            onChange={(e) =>
              onChange({ ...availability, is_temporarily_unavailable: e.target.checked })
            }
            disabled={disabled}
          />
          Mark as Temporarily Unavailable (preserves listing without accepting requests)
        </label>
        {availability.is_temporarily_unavailable && (
          <Input
            label="Unavailability Note (shown publicly)"
            placeholder="e.g., Seasonal maintenance until next month"
            value={availability.unavailability_reason ?? ""}
            onChange={(e) => onChange({ ...availability, unavailability_reason: e.target.value })}
            disabled={disabled}
          />
        )}
      </div>

      {/* Time Slots */}
      <div className="space-y-3 border-t border-slate-200 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <Clock className="size-3.5 text-[#126B45]" />
              Configured Time Slots / Sessions (Optional, Asia/Kolkata)
            </h4>
            <p className="text-[11px] text-slate-500">
              Non-overlapping session timings for guides, cultural shows, adventure, or rural tours.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={addSlot} disabled={disabled}>
            <Plus className="size-3.5" />
            Add Time Slot
          </Button>
        </div>

        {availability.time_slots.length > 0 && (
          <div className="space-y-2.5">
            {availability.time_slots.map((slot, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-5"
              >
                <Input
                  label="Slot Name"
                  value={slot.slot_label}
                  onChange={(e) => updateSlot(idx, { slot_label: e.target.value })}
                  disabled={disabled}
                />
                <Input
                  label="Start (IST)"
                  type="time"
                  value={slot.start_time}
                  onChange={(e) => updateSlot(idx, { start_time: e.target.value })}
                  disabled={disabled}
                />
                <Input
                  label="End (IST)"
                  type="time"
                  value={slot.end_time}
                  onChange={(e) => updateSlot(idx, { end_time: e.target.value })}
                  disabled={disabled}
                />
                <Input
                  label="Capacity"
                  type="number"
                  min={1}
                  value={String(slot.capacity)}
                  onChange={(e) =>
                    updateSlot(idx, {
                      capacity: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                    })
                  }
                  disabled={disabled}
                />
                <div className="flex items-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeSlot(idx)}
                    disabled={disabled}
                  >
                    <Trash2 className="size-4 text-rose-600" />
                    Remove
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Date Calendar Overrides & Blocked Dates */}
      <div className="space-y-3 border-t border-slate-200 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <CalendarOff className="size-3.5 text-[#126B45]" />
              Date-Specific Availability &amp; Blocked Dates
            </h4>
            <p className="text-[11px] text-slate-500">
              Block holidays/private dates or adjust inventory/capacity for specific calendar dates.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => addDateOverride(true)}
              disabled={disabled}
            >
              <Plus className="size-3.5" />
              Block a Date
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => addDateOverride(false)}
              disabled={disabled}
            >
              <Plus className="size-3.5" />
              Custom Date Capacity
            </Button>
          </div>
        </div>

        {availability.date_overrides.length > 0 && (
          <div className="space-y-2.5">
            {availability.date_overrides.map((ov, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-5"
              >
                <Input
                  label="Date"
                  type="date"
                  value={ov.available_date}
                  onChange={(e) => updateDateOverride(idx, { available_date: e.target.value })}
                  disabled={disabled}
                />
                <div className="flex flex-col gap-1.5">
                  <Label className="text-sm font-semibold text-ink">Status</Label>
                  <select
                    value={ov.is_blocked ? "blocked" : "open"}
                    onChange={(e) => {
                      const blocked = e.target.value === "blocked";
                      updateDateOverride(idx, {
                        is_blocked: blocked,
                        total_capacity: blocked ? 0 : Math.max(1, ov.total_capacity || 1),
                      });
                    }}
                    disabled={disabled}
                    className="h-10 rounded-xl border border-input bg-white px-3 text-sm text-ink"
                  >
                    <option value="blocked">Blocked</option>
                    <option value="open">Custom Inventory</option>
                  </select>
                </div>
                <Input
                  label="Capacity"
                  type="number"
                  min={0}
                  value={String(ov.total_capacity)}
                  disabled={disabled || ov.is_blocked}
                  onChange={(e) =>
                    updateDateOverride(idx, {
                      total_capacity: Math.max(0, Number.parseInt(e.target.value, 10) || 0),
                    })
                  }
                />
                <Input
                  label="Note"
                  placeholder="Optional reason"
                  value={ov.notes ?? ""}
                  onChange={(e) => updateDateOverride(idx, { notes: e.target.value })}
                  disabled={disabled}
                />
                <div className="flex items-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeDateOverride(idx)}
                    disabled={disabled}
                  >
                    <Trash2 className="size-4 text-rose-600" />
                    Remove
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
