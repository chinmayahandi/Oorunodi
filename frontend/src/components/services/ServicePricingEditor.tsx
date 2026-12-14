"use client";

import { Plus, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CATEGORY_ALLOWED_PRICING_UNITS,
  PRICING_UNIT_LABELS,
  type SeasonalPricingPayload,
  type ServicePricingTierPayload,
  computeDiscountPercent,
} from "@/services/service-management.service";
import type { PricingUnitType } from "@/types/api";

export interface ServicePricingEditorProps {
  categorySlug: string;
  pricing: ServicePricingTierPayload[];
  seasonalPricing: SeasonalPricingPayload[];
  onChangePricing: (next: ServicePricingTierPayload[]) => void;
  onChangeSeasonal: (next: SeasonalPricingPayload[]) => void;
  disabled?: boolean;
}

function rupeesToPaise(raw: string): number {
  const num = Number.parseFloat(raw);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100);
}

function paiseToRupeesString(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return "";
  return String(paise / 100);
}

export function ServicePricingEditor({
  categorySlug,
  pricing,
  seasonalPricing,
  onChangePricing,
  onChangeSeasonal,
  disabled = false,
}: ServicePricingEditorProps) {
  const allowedUnits = CATEGORY_ALLOWED_PRICING_UNITS[categorySlug] ?? ["per_person"];

  const addTier = () => {
    onChangePricing([
      ...pricing,
      {
        pricing_label: pricing.length === 0 ? "Standard Rate" : `Rate Option ${pricing.length + 1}`,
        unit_type: allowedUnits[0]!,
        base_amount_paise: 150000,
        discounted_amount_paise: null,
        min_participants: 1,
        max_participants: null,
        is_active: true,
      },
    ]);
  };

  const updateTier = (idx: number, patch: Partial<ServicePricingTierPayload>) => {
    onChangePricing(pricing.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const removeTier = (idx: number) => {
    onChangePricing(pricing.filter((_, i) => i !== idx));
  };

  const addSeason = () => {
    const today = new Date().toISOString().slice(0, 10);
    onChangeSeasonal([
      ...seasonalPricing,
      {
        season_name: "Peak / Festival Season",
        start_date: today,
        end_date: today,
        price_paise: pricing[0]?.base_amount_paise ?? 200000,
        discounted_amount_paise: null,
        priority: seasonalPricing.length + 1,
        is_active: true,
      },
    ]);
  };

  const updateSeason = (idx: number, patch: Partial<SeasonalPricingPayload>) => {
    onChangeSeasonal(seasonalPricing.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const removeSeason = (idx: number) => {
    onChangeSeasonal(seasonalPricing.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-6">
      {/* Base INR Pricing Tiers */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">INR Pricing Tiers</h3>
            <p className="text-xs text-slate-500">
              All rates are saved in Indian Rupees (INR). Discount % updates automatically when an
              offer price is lower than base price.
            </p>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={addTier} disabled={disabled}>
            <Plus className="size-3.5" />
            Add Rate Tier
          </Button>
        </div>

        {pricing.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-500">
            No pricing tiers added yet. Click &ldquo;Add Rate Tier&rdquo; to set at least one INR rate.
          </div>
        ) : (
          <div className="space-y-3">
            {pricing.map((tier, idx) => {
              const discPct = computeDiscountPercent(
                tier.base_amount_paise,
                tier.discounted_amount_paise
              );
              const invalidDiscount =
                tier.discounted_amount_paise !== null &&
                tier.discounted_amount_paise !== undefined &&
                tier.discounted_amount_paise > tier.base_amount_paise;

              return (
                <div
                  key={idx}
                  className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-700">
                        Tier #{idx + 1}
                      </span>
                      {discPct > 0 && <Badge variant="forest">{discPct}% OFF</Badge>}
                      {invalidDiscount && (
                        <Badge variant="cultural">Offer cannot exceed base price</Badge>
                      )}
                    </div>
                    {pricing.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => removeTier(idx)}
                        disabled={disabled}
                      >
                        <Trash2 className="size-3.5 text-rose-600" />
                        Remove
                      </Button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <Input
                      label="Rate Label *"
                      placeholder="e.g., Standard Room / Half-Day Tour"
                      value={tier.pricing_label}
                      onChange={(e) => updateTier(idx, { pricing_label: e.target.value })}
                      disabled={disabled}
                    />
                    <div className="flex flex-col gap-1.5">
                      <Label className="text-sm font-semibold text-ink">Pricing Unit *</Label>
                      <select
                        value={tier.unit_type}
                        onChange={(e) =>
                          updateTier(idx, { unit_type: e.target.value as PricingUnitType })
                        }
                        disabled={disabled}
                        className="h-10 rounded-xl border border-input bg-white px-3 text-sm text-ink"
                      >
                        {allowedUnits.map((u) => (
                          <option key={u} value={u}>
                            {PRICING_UNIT_LABELS[u]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <Input
                      label="Base Price (INR ₹) *"
                      type="number"
                      min={0}
                      step="1"
                      value={paiseToRupeesString(tier.base_amount_paise)}
                      onChange={(e) =>
                        updateTier(idx, { base_amount_paise: rupeesToPaise(e.target.value) })
                      }
                      disabled={disabled}
                    />
                    <Input
                      label="Offer Price (INR ₹, optional)"
                      type="number"
                      min={0}
                      step="1"
                      placeholder="Leave empty for no discount"
                      value={paiseToRupeesString(tier.discounted_amount_paise)}
                      onChange={(e) =>
                        updateTier(idx, {
                          discounted_amount_paise:
                            e.target.value === "" ? null : rupeesToPaise(e.target.value),
                        })
                      }
                      disabled={disabled}
                    />
                    <Input
                      label="Min Guests / Quantity"
                      type="number"
                      min={1}
                      value={String(tier.min_participants)}
                      onChange={(e) =>
                        updateTier(idx, {
                          min_participants: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                        })
                      }
                      disabled={disabled}
                    />
                    <Input
                      label="Max Guests / Quantity (optional)"
                      type="number"
                      min={1}
                      value={tier.max_participants ?? ""}
                      onChange={(e) =>
                        updateTier(idx, {
                          max_participants:
                            e.target.value === ""
                              ? null
                              : Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                        })
                      }
                      disabled={disabled}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Optional Seasonal Pricing */}
      <div className="space-y-3 border-t border-slate-200 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Seasonal / Date-Range Pricing (Optional)
            </h3>
            <p className="text-xs text-slate-500">
              Configure peak holiday or monsoon rates. Lower priority number (e.g., 1) takes
              precedence when dates overlap.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={addSeason} disabled={disabled}>
            <Plus className="size-3.5" />
            Add Seasonal Rule
          </Button>
        </div>

        {seasonalPricing.length > 0 && (
          <div className="space-y-3">
            {seasonalPricing.map((sp, idx) => {
              const sPct = computeDiscountPercent(sp.price_paise, sp.discounted_amount_paise);
              return (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-2 lg:grid-cols-6"
                >
                  <div className="lg:col-span-2">
                    <Input
                      label="Season Name *"
                      value={sp.season_name}
                      onChange={(e) => updateSeason(idx, { season_name: e.target.value })}
                      disabled={disabled}
                    />
                  </div>
                  <Input
                    label="Start Date *"
                    type="date"
                    value={sp.start_date}
                    onChange={(e) => updateSeason(idx, { start_date: e.target.value })}
                    disabled={disabled}
                  />
                  <Input
                    label="End Date *"
                    type="date"
                    value={sp.end_date}
                    onChange={(e) => updateSeason(idx, { end_date: e.target.value })}
                    disabled={disabled}
                  />
                  <Input
                    label={`Rate (₹)${sPct > 0 ? ` · ${sPct}% OFF` : ""}`}
                    type="number"
                    min={0}
                    value={paiseToRupeesString(sp.price_paise)}
                    onChange={(e) =>
                      updateSeason(idx, { price_paise: rupeesToPaise(e.target.value) })
                    }
                    disabled={disabled}
                  />
                  <div className="flex items-end gap-2">
                    <Input
                      label="Priority"
                      type="number"
                      min={1}
                      value={String(sp.priority)}
                      onChange={(e) =>
                        updateSeason(idx, {
                          priority: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                        })
                      }
                      disabled={disabled}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => removeSeason(idx)}
                      disabled={disabled}
                      aria-label="Remove seasonal rule"
                    >
                      <Trash2 className="size-4 text-rose-600" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
