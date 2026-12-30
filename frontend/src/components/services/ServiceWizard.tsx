"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  ImagePlus,
  Loader2,
  Save,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from "lucide-react";

import { ErrorState } from "@/components/common/ErrorState";
import { CategoryServiceFields } from "@/components/services/CategoryServiceFields";
import { ServiceAvailabilityEditor } from "@/components/services/ServiceAvailabilityEditor";
import { ServicePricingEditor } from "@/components/services/ServicePricingEditor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { formatPaiseToInr } from "@/lib/i18n";
import { fetchAllDistrictOptions } from "@/services/business.service";
import {
  CATEGORY_ALLOWED_PRICING_UNITS,
  CATEGORY_DEFAULT_AVAILABILITY_MODE,
  PRICING_UNIT_LABELS,
  type SeasonalPricingPayload,
  type ServiceAvailabilityPayload,
  type ServicePricingTierPayload,
  createBusinessService,
  fetchEligibleServiceContexts,
  manageServiceImages,
  transitionServiceStatus,
  updateBusinessService,
  updateServiceAvailability,
  updateServicePricing,
} from "@/services/service-management.service";
import { uploadMediaAsset } from "@/services/storage.service";
import type {
  EligibleBusinessCategoryContext,
  ServiceDetailOut,
  ServiceImageOut,
} from "@/types/api";
import type { PublicDistrictSummary } from "@/types/public";

const WIZARD_STEPS = [
  { id: 1, label: "Business & Category" },
  { id: 2, label: "Service Details" },
  { id: 3, label: "Images" },
  { id: 4, label: "Pricing (INR)" },
  { id: 5, label: "Availability" },
  { id: 6, label: "Preview & Publish" },
] as const;

export interface ServiceWizardProps {
  accessToken: string;
  initialService?: ServiceDetailOut | null;
  initialStep?: number;
  onUpdated?: (updated: ServiceDetailOut) => void;
}

function splitLines(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function ServiceWizard({
  accessToken,
  initialService = null,
  initialStep = 1,
  onUpdated,
}: ServiceWizardProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [step, setStep] = useState<number>(initialService ? Math.max(2, initialStep) : initialStep);
  const [contexts, setContexts] = useState<EligibleBusinessCategoryContext[]>([]);
  const [districts, setDistricts] = useState<PublicDistrictSummary[]>([]);
  const [loadingContexts, setLoadingContexts] = useState(!initialService);

  const [serviceId, setServiceId] = useState<string | null>(initialService?.id ?? null);
  const [status, setStatus] = useState<string>(initialService?.publication_status ?? "draft");
  const [slug, setSlug] = useState<string | null>(initialService?.slug ?? null);

  // Step 1
  const [businessId, setBusinessId] = useState<string>(initialService?.business_id ?? "");
  const [categorySlug, setCategorySlug] = useState<string>(initialService?.category_slug ?? "");

  // Step 2
  const [title, setTitle] = useState(initialService?.title ?? "");
  const [summary, setSummary] = useState(initialService?.summary ?? "");
  const [description, setDescription] = useState(initialService?.description ?? "");
  const [districtId, setDistrictId] = useState(initialService?.district_id ?? "");
  const [locality, setLocality] = useState(initialService?.locality ?? "");
  const [locationLabel, setLocationLabel] = useState(initialService?.location_label ?? "");
  const [latitude, setLatitude] = useState(
    initialService?.latitude != null ? String(initialService.latitude) : ""
  );
  const [longitude, setLongitude] = useState(
    initialService?.longitude != null ? String(initialService.longitude) : ""
  );
  const [includedText, setIncludedText] = useState((initialService?.included_items ?? []).join(", "));
  const [excludedText, setExcludedText] = useState((initialService?.excluded_items ?? []).join(", "));
  const [categoryDetails, setCategoryDetails] = useState<Record<string, unknown>>(
    initialService?.category_details ?? {}
  );

  // Step 3
  const [images, setImages] = useState<ServiceImageOut[]>(initialService?.images ?? []);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [managingImageId, setManagingImageId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Step 4
  const [pricing, setPricing] = useState<ServicePricingTierPayload[]>(
    initialService?.pricing?.map((p) => ({
      pricing_label: p.pricing_label,
      unit_type: p.unit_type,
      base_amount_paise: p.base_amount_paise,
      discounted_amount_paise: p.discounted_amount_paise ?? null,
      min_participants: p.min_participants,
      max_participants: p.max_participants ?? null,
      is_active: p.is_active,
    })) ?? []
  );
  const [seasonalPricing, setSeasonalPricing] = useState<SeasonalPricingPayload[]>(
    initialService?.seasonal_pricing?.map((sp) => ({
      season_name: sp.season_name,
      start_date: sp.start_date,
      end_date: sp.end_date,
      price_paise: sp.price_paise,
      discounted_amount_paise: sp.discounted_amount_paise ?? null,
      priority: sp.priority,
      is_active: sp.is_active,
    })) ?? []
  );

  // Step 5
  const [availability, setAvailability] = useState<ServiceAvailabilityPayload>(() => {
    if (initialService?.availability_schedule) {
      return {
        availability_mode: initialService.availability_schedule.availability_mode,
        timezone: "Asia/Kolkata",
        available_weekdays: initialService.availability_schedule.available_weekdays,
        operating_start_time:
          initialService.availability_schedule.operating_start_time ?? "08:00",
        operating_end_time: initialService.availability_schedule.operating_end_time ?? "20:00",
        time_slots: initialService.availability_schedule.time_slots ?? [],
        default_capacity: initialService.availability_schedule.default_capacity,
        is_temporarily_unavailable:
          initialService.availability_schedule.is_temporarily_unavailable,
        unavailability_reason: initialService.availability_schedule.unavailability_reason ?? "",
        date_overrides: (initialService.date_overrides ?? []).map((d) => ({
          available_date: d.available_date,
          total_capacity: d.total_capacity,
          is_blocked: d.is_blocked,
          start_time: d.start_time ?? null,
          end_time: d.end_time ?? null,
          notes: d.notes ?? null,
        })),
      };
    }
    return {
      availability_mode:
        CATEGORY_DEFAULT_AVAILABILITY_MODE[initialService?.category_slug ?? "accommodation"],
      timezone: "Asia/Kolkata",
      available_weekdays: [1, 2, 3, 4, 5, 6, 7],
      operating_start_time: "08:00",
      operating_end_time: "20:00",
      time_slots: [],
      default_capacity: 1,
      is_temporarily_unavailable: false,
      unavailability_reason: "",
      date_overrides: [],
    };
  });

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetchEligibleServiceContexts(accessToken),
      fetchAllDistrictOptions(),
    ])
      .then(([ctxRes, dList]) => {
        setContexts(ctxRes.data);
        setDistricts(dList);
        if (!initialService && ctxRes.data.length > 0) {
          const first = ctxRes.data[0]!;
          setBusinessId((prev) => prev || first.business_id);
          setDistrictId((prev) => prev || (first.district_id ?? ""));
          setLocality((prev) => prev || (first.locality ?? ""));
          const firstCat = first.approved_categories[0];
          if (firstCat) {
            setCategorySlug((prev) => prev || firstCat.category_slug);
            setPricing((prev) =>
              prev.length > 0
                ? prev
                : [
                    {
                      pricing_label: "Standard Rate",
                      unit_type:
                        CATEGORY_ALLOWED_PRICING_UNITS[firstCat.category_slug]?.[0] ?? "per_person",
                      base_amount_paise: 150000,
                      discounted_amount_paise: null,
                      min_participants: 1,
                      max_participants: null,
                      is_active: true,
                    },
                  ]
            );
            setAvailability((prev) => ({
              ...prev,
              availability_mode:
                CATEGORY_DEFAULT_AVAILABILITY_MODE[firstCat.category_slug] ?? "scheduled_sessions",
            }));
          }
        }
      })
      .catch((err) => {
        setErrorMsg(
          err instanceof Error ? err.message : "Could not load eligible businesses."
        );
      })
      .finally(() => setLoadingContexts(false));
  }, [accessToken, initialService]);

  const activeBizContext = contexts.find((c) => c.business_id === businessId) ?? null;

  const syncFromResponse = (detail: ServiceDetailOut) => {
    setServiceId(detail.id);
    setStatus(detail.publication_status);
    setSlug(detail.slug);
    setImages(detail.images);
    onUpdated?.(detail);
  };

  const handleSelectBusiness = (nextBizId: string) => {
    setBusinessId(nextBizId);
    const matched = contexts.find((c) => c.business_id === nextBizId);
    if (matched) {
      setDistrictId(matched.district_id ?? "");
      setLocality(matched.locality ?? "");
      const firstCat = matched.approved_categories[0];
      if (firstCat) {
        handleSelectCategory(firstCat.category_slug);
      } else {
        setCategorySlug("");
      }
    }
  };

  const handleSelectCategory = (nextSlug: string) => {
    setCategorySlug(nextSlug);
    const defaultUnit = CATEGORY_ALLOWED_PRICING_UNITS[nextSlug]?.[0] ?? "per_person";
    setPricing([
      {
        pricing_label: "Standard Rate",
        unit_type: defaultUnit,
        base_amount_paise: 150000,
        discounted_amount_paise: null,
        min_participants: 1,
        max_participants: null,
        is_active: true,
      },
    ]);
    setAvailability((prev) => ({
      ...prev,
      availability_mode: CATEGORY_DEFAULT_AVAILABILITY_MODE[nextSlug] ?? "scheduled_sessions",
    }));
  };

  const ensureServiceSaved = async (): Promise<string | null> => {
    if (!businessId || !categorySlug) {
      setErrorMsg("Select an approved business and approved category first.");
      return null;
    }
    if (title.trim().length < 2) {
      setErrorMsg("Enter a service name (at least 2 characters).");
      return null;
    }

    const parsedLat = latitude.trim() ? Number(latitude) : null;
    const parsedLng = longitude.trim() ? Number(longitude) : null;
    const validLat = parsedLat !== null && Number.isFinite(parsedLat) ? parsedLat : null;
    const validLng = parsedLng !== null && Number.isFinite(parsedLng) ? parsedLng : null;

    if (!serviceId) {
      const res = await createBusinessService(accessToken, {
        business_id: businessId,
        category_slug: categorySlug,
        title: title.trim(),
        summary: summary.trim() || null,
        description: description.trim() || null,
        district_id: districtId || null,
        locality: locality.trim() || null,
        location_label: locationLabel.trim() || null,
        latitude: validLat,
        longitude: validLng,
        included_items: splitLines(includedText),
        excluded_items: splitLines(excludedText),
        category_details: categoryDetails,
        pricing: pricing.length > 0 ? pricing : undefined,
        seasonal_pricing: seasonalPricing,
        availability,
      });
      syncFromResponse(res.data);
      return res.data.id;
    }

    const res = await updateBusinessService(accessToken, serviceId, {
      title: title.trim(),
      summary: summary.trim() || null,
      description: description.trim() || null,
      district_id: districtId || null,
      locality: locality.trim() || null,
      location_label: locationLabel.trim() || null,
      latitude: validLat,
      longitude: validLng,
      included_items: splitLines(includedText),
      excluded_items: splitLines(excludedText),
      category_details: categoryDetails,
    });
    syncFromResponse(res.data);
    return res.data.id;
  };

  const handleSaveStep = async (nextStep?: number) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      if (step === 1) {
        if (!businessId || !categorySlug) {
          setErrorMsg("Select an approved business and approved category.");
          return;
        }
        if (nextStep) setStep(nextStep);
        return;
      }

      if (step === 2) {
        const sid = await ensureServiceSaved();
        if (!sid) return;
        toast({ title: "Service details saved", variant: "success" });
      } else if (step === 4) {
        const sid = await ensureServiceSaved();
        if (!sid) return;
        if (pricing.length === 0) {
          setErrorMsg("Add at least one INR pricing tier.");
          return;
        }
        const res = await updateServicePricing(accessToken, sid, {
          pricing,
          seasonal_pricing: seasonalPricing,
        });
        syncFromResponse(res.data);
        toast({ title: "Pricing saved", variant: "success" });
      } else if (step === 5) {
        const sid = await ensureServiceSaved();
        if (!sid) return;
        const res = await updateServiceAvailability(accessToken, sid, availability);
        syncFromResponse(res.data);
        toast({ title: "Availability saved", variant: "success" });
      } else if (step === 3 && !serviceId) {
        const sid = await ensureServiceSaved();
        if (!sid) return;
      }

      if (nextStep) setStep(nextStep);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save changes.");
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = async (file: File | undefined, scope: "service_cover" | "service_gallery") => {
    if (!file) return;
    setErrorMsg(null);
    const setBusy = scope === "service_cover" ? setUploadingCover : setUploadingGallery;
    setBusy(true);
    try {
      const sid = serviceId ?? (await ensureServiceSaved());
      if (!sid) return;

      const uploaded = await uploadMediaAsset(accessToken, {
        scope,
        file,
        businessId,
        serviceId: sid,
        altText: title || file.name,
      });

      if (uploaded.data.secure_url) {
        setImages((prev) => {
          const filtered =
            scope === "service_cover" ? prev.filter((i) => i.image_role !== "cover") : prev;
          return [
            ...filtered,
            {
              id: uploaded.data.id,
              image_role: scope === "service_cover" ? "cover" : "gallery",
              secure_url: uploaded.data.secure_url!,
              alt_text: title || file.name,
              is_primary: scope === "service_cover",
              sort_order: filtered.length,
            },
          ];
        });
      }
      toast({
        title: scope === "service_cover" ? "Cover image uploaded" : "Gallery photo uploaded",
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleSetCoverImage = async (imgId: string) => {
    if (!serviceId) return;
    setManagingImageId(imgId);
    setErrorMsg(null);
    try {
      const res = await manageServiceImages(accessToken, serviceId, { cover_image_id: imgId });
      syncFromResponse(res.data);
      toast({ title: "Cover photograph updated", variant: "success" });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update cover photograph.");
    } finally {
      setManagingImageId(null);
    }
  };

  const handleMoveImage = async (imgId: string, dir: -1 | 1) => {
    if (!serviceId) return;
    const idx = images.findIndex((i) => i.id === imgId);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= images.length) return;
    const nextOrder = [...images];
    const [moved] = nextOrder.splice(idx, 1);
    if (!moved) return;
    nextOrder.splice(targetIdx, 0, moved);
    setImages(nextOrder);
    setManagingImageId(imgId);
    try {
      const res = await manageServiceImages(accessToken, serviceId, {
        ordered_image_ids: nextOrder.map((i) => i.id),
      });
      syncFromResponse(res.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not reorder photographs.");
    } finally {
      setManagingImageId(null);
    }
  };

  const handleRemoveImage = async (imgId: string) => {
    if (!serviceId) return;
    setManagingImageId(imgId);
    setErrorMsg(null);
    try {
      const res = await manageServiceImages(accessToken, serviceId, { remove_image_id: imgId });
      syncFromResponse(res.data);
      toast({
        title: "Photograph removed from listing gallery",
        description: "Historical booking asset snapshots remain safely preserved.",
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not remove photograph.");
    } finally {
      setManagingImageId(null);
    }
  };

  const handleStatusTransition = async (action: "publish" | "unpublish" | "archive" | "restore_draft") => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const sid = await ensureServiceSaved();
      if (!sid) return;
      if (pricing.length > 0 && action === "publish") {
        await updateServicePricing(accessToken, sid, {
          pricing,
          seasonal_pricing: seasonalPricing,
        });
        await updateServiceAvailability(accessToken, sid, availability);
      }
      const res = await transitionServiceStatus(accessToken, sid, action);
      syncFromResponse(res.data);
      toast({
        title: action === "publish" ? "Service published live" : `Service moved to ${res.data.publication_status}`,
        variant: "success",
      });
      if (!initialService && action === "publish") {
        router.push(`/business/services/${res.data.id}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not update service status.";
      setErrorMsg(msg);
      if (msg.toLowerCase().includes("category details")) {
        setStep(2);
      }
    } finally {
      setSaving(false);
    }
  };

  if (loadingContexts) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
        <Loader2 className="size-4 animate-spin text-[#126B45]" />
        Loading your approved businesses and categories...
      </div>
    );
  }

  if (!initialService && contexts.length === 0) {
    return (
      <div className="space-y-4 rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">
        <h2 className="font-semibold">Approved Business Required</h2>
        <p className="text-xs text-amber-900">
          Services can only be created once your business and at least one service category are
          verified and approved by an administrator.
        </p>
        <Button variant="primary" size="sm" asChild>
          <Link href="/business/businesses">View My Businesses</Link>
        </Button>
      </div>
    );
  }

  const coverImg = images.find((i) => i.image_role === "cover") ?? images[0];
  const galleryImgs = images.filter((i) => i.image_role !== "cover");

  return (
    <div className="space-y-5">
      {/* Step Progress */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {WIZARD_STEPS.map((st) => {
          const active = step === st.id;
          const completed = step > st.id || (Boolean(serviceId) && st.id < 6);
          const clickable = st.id === 1 ? !serviceId : Boolean(serviceId || businessId);
          return (
            <button
              key={st.id}
              type="button"
              disabled={!clickable || saving}
              onClick={() => clickable && setStep(st.id)}
              className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                active
                  ? "border-[#126B45] bg-[#126B45] text-white"
                  : completed
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span
                className={`inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                  active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-700"
                }`}
              >
                {completed && !active ? <Check className="size-3" /> : st.id}
              </span>
              <span className="truncate">{st.label}</span>
            </button>
          );
        })}
      </div>

      {errorMsg && <ErrorState title="Validation / Save Error" message={errorMsg} />}

      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        {/* Step 1: Select Approved Business & Approved Category */}
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                1. Select Approved Business &amp; Category
              </h2>
              <p className="text-xs text-slate-500">
                Choose the registered business and one of its approved service categories.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-ink">Approved Business *</Label>
                <select
                  value={businessId}
                  disabled={Boolean(serviceId)}
                  onChange={(e) => handleSelectBusiness(e.target.value)}
                  className="h-10 w-full rounded-xl border border-input bg-white px-3 text-sm text-ink"
                >
                  {contexts.map((c) => (
                    <option key={c.business_id} value={c.business_id}>
                      {c.business_name} ({c.registration_ref})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-ink">Approved Category *</Label>
                <select
                  value={categorySlug}
                  disabled={Boolean(serviceId)}
                  onChange={(e) => handleSelectCategory(e.target.value)}
                  className="h-10 w-full rounded-xl border border-input bg-white px-3 text-sm text-ink"
                >
                  {(activeBizContext?.approved_categories ?? []).map((cat) => (
                    <option key={cat.category_id} value={cat.category_slug}>
                      {cat.category_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {galleryImgs.length === 0 && (
              <p className="text-[11px] text-slate-400">
                Upload multiple photos to reorder, set your cover image, or preview fullscreen.
              </p>
            )}
            {previewUrl && (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
                onClick={() => setPreviewUrl(null)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt={title || "Service preview"}
                  className="max-h-[85vh] max-w-full rounded-2xl object-contain"
                />
              </div>
            )}
          </div>
        )}

        {/* Step 2: Common Info + Dynamic Category Fields */}
        {step === 2 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                2. Service Information &amp; Category Specifications
              </h2>
              <p className="text-xs text-slate-500">
                Only fields relevant to the selected approved category are shown below.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Input
                  label="Service Name *"
                  placeholder="e.g., Misty Coffee Estate Cottage"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Input
                  label="Short Summary *"
                  placeholder="Concise one-line overview for category and search cards"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Label className="mb-1.5 block text-sm font-semibold text-ink">
                  Detailed Description *
                </Label>
                <Textarea
                  rows={4}
                  placeholder="Describe the experience, guest expectations, heritage/local context, and service quality..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-ink">Karnataka District</Label>
                <select
                  value={districtId}
                  onChange={(e) => setDistrictId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-input bg-white px-3 text-sm text-ink"
                >
                  <option value="">Reuse business district</option>
                  {districts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <Input
                label="Locality / Town"
                placeholder="e.g., Madikeri"
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
              />
              <div className="sm:col-span-2">
                <Input
                  label="Specific Meeting / Property Landmark (optional)"
                  placeholder="e.g., Opposite Suntikoppa Estate Gate"
                  value={locationLabel}
                  onChange={(e) => setLocationLabel(e.target.value)}
                />
              </div>
              <Input
                label="Map Latitude (optional, Karnataka 11.5–18.5)"
                type="number"
                step="0.0001"
                placeholder="e.g., 12.4250"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
              />
              <Input
                label="Map Longitude (optional, Karnataka 74.0–78.6)"
                type="number"
                step="0.0001"
                placeholder="e.g., 75.7390"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
              />
              <Input
                label="Included Facilities / Activities (comma-separated)"
                placeholder="Breakfast, Wi-Fi, Guided Walk"
                value={includedText}
                onChange={(e) => setIncludedText(e.target.value)}
              />
              <Input
                label="Excluded Items / Conditions (comma-separated)"
                placeholder="Airport pickup, Personal gear"
                value={excludedText}
                onChange={(e) => setExcludedText(e.target.value)}
              />
            </div>

            <div className="border-t border-slate-200 pt-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 capitalize">
                {categorySlug.replace("-", " ")} Specifications
              </h3>
              <CategoryServiceFields
                categorySlug={categorySlug}
                details={categoryDetails}
                onChange={setCategoryDetails}
              />
            </div>
            {galleryImgs.length === 0 && (
              <p className="text-[11px] text-slate-400">
                Upload multiple photos to reorder, set your cover image, or preview fullscreen.
              </p>
            )}
            {previewUrl && (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
                onClick={() => setPreviewUrl(null)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt={title || "Service preview"}
                  className="max-h-[85vh] max-w-full rounded-2xl object-contain"
                />
              </div>
            )}
          </div>
        )}

        {/* Step 3: Cloudinary Service Cover & Gallery */}
        {step === 3 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                3. Service Cover &amp; Photo Gallery
              </h2>
              <p className="text-xs text-slate-500">
                Images are stored securely under your business and service folder in Cloudinary.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900">Cover Image</span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#126B45] hover:bg-slate-50">
                    {uploadingCover ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Upload className="size-3.5" />
                    )}
                    Upload Cover
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={uploadingCover}
                      onChange={(e) => handleImageUpload(e.target.files?.[0], "service_cover")}
                    />
                  </label>
                </div>
                {coverImg ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={coverImg.secure_url}
                    alt={coverImg.alt_text ?? title}
                    className="aspect-[16/10] w-full rounded-lg border border-slate-200 object-cover"
                  />
                ) : (
                  <div className="flex aspect-[16/10] items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-400">
                    No cover photo uploaded yet
                  </div>
                )}
              </div>

              <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900">
                    Gallery Photos ({galleryImgs.length})
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#126B45] hover:bg-slate-50">
                    {uploadingGallery ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="size-3.5" />
                    )}
                    Add Photo
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={uploadingGallery}
                      onChange={(e) => handleImageUpload(e.target.files?.[0], "service_gallery")}
                    />
                  </label>
                </div>
                {galleryImgs.length > 0 ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {images.map((img, idx) => (
                      <div
                        key={img.id}
                        className="rounded-xl border border-[#E4DEC9] bg-[#FAF7F0] p-2 space-y-2"
                      >
                        <button
                          type="button"
                          onClick={() => setPreviewUrl(img.secure_url)}
                          className="relative block aspect-[16/10] w-full overflow-hidden rounded-lg border border-slate-200"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={img.secure_url}
                            alt={img.alt_text ?? title}
                            className="size-full object-cover"
                          />
                          {img.is_primary && (
                            <span className="absolute top-1.5 left-1.5 rounded-full bg-[#064E3B] px-2 py-0.5 text-[10px] font-semibold text-white">
                              Cover
                            </span>
                          )}
                        </button>
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0 || managingImageId !== null}
                              onClick={() => handleMoveImage(img.id, -1)}
                              aria-label="Move photo earlier"
                              className="inline-flex size-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                            >
                              <ChevronLeft className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === images.length - 1 || managingImageId !== null}
                              onClick={() => handleMoveImage(img.id, 1)}
                              aria-label="Move photo later"
                              className="inline-flex size-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                            >
                              <ChevronRight className="size-3.5" />
                            </button>
                          </div>
                          <div className="flex items-center gap-1">
                            {!img.is_primary && (
                              <button
                                type="button"
                                disabled={managingImageId !== null}
                                onClick={() => handleSetCoverImage(img.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#D4DEC9] bg-white px-2 py-1 text-[10px] font-semibold text-[#064E3B] hover:bg-[#EEF5F1]"
                              >
                                <Star className="size-3" />
                                Set Cover
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={managingImageId !== null}
                              onClick={() => handleRemoveImage(img.id)}
                              aria-label="Remove photograph"
                              className="inline-flex size-7 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex aspect-[16/10] items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-400">
                    Add optional gallery photos showcasing facilities, vehicles, food, or craft
                  </div>
                )}
              </div>
            </div>
            {galleryImgs.length === 0 && (
              <p className="text-[11px] text-slate-400">
                Upload multiple photos to reorder, set your cover image, or preview fullscreen.
              </p>
            )}
            {previewUrl && (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
                onClick={() => setPreviewUrl(null)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt={title || "Service preview"}
                  className="max-h-[85vh] max-w-full rounded-2xl object-contain"
                />
              </div>
            )}
          </div>
        )}

        {/* Step 4: Pricing */}
        {step === 4 && (
          <ServicePricingEditor
            categorySlug={categorySlug}
            pricing={pricing}
            seasonalPricing={seasonalPricing}
            onChangePricing={setPricing}
            onChangeSeasonal={setSeasonalPricing}
            disabled={saving}
          />
        )}

        {/* Step 5: Availability */}
        {step === 5 && (
          <ServiceAvailabilityEditor
            categorySlug={categorySlug}
            availability={availability}
            onChange={setAvailability}
            disabled={saving}
          />
        )}

        {/* Step 6: Preview & Publish */}
        {step === 6 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  6. Service Preview &amp; Publication
                </h2>
                <p className="text-xs text-slate-500">
                  Review your service before publishing it live on OoruNodi.
                </p>
              </div>
              <Badge variant={status === "published" ? "forest" : "gold"}>{status}</Badge>
            </div>

            <div className="grid grid-cols-1 gap-5 rounded-xl border border-slate-200 bg-[#F8FAF9] p-5 md:grid-cols-12">
              <div className="md:col-span-5">
                {coverImg ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={coverImg.secure_url}
                    alt={title}
                    className="aspect-[16/10] w-full rounded-xl border border-slate-200 object-cover"
                  />
                ) : (
                  <div className="flex aspect-[16/10] items-center justify-center rounded-xl border border-slate-200 bg-white text-xs text-slate-400">
                    No cover photo
                  </div>
                )}
              </div>
              <div className="space-y-2.5 md:col-span-7">
                <p className="text-xs font-semibold text-[#126B45] uppercase">
                  {categorySlug.replace("-", " ")}
                </p>
                <h3 className="text-xl font-bold text-slate-900">{title || "Untitled Service"}</h3>
                <p className="text-xs text-slate-600">{summary || description}</p>
                {pricing[0] && (
                  <p className="text-sm font-bold text-[#126B45]">
                    {formatPaiseToInr(
                      pricing[0].discounted_amount_paise ?? pricing[0].base_amount_paise
                    )}{" "}
                    <span className="text-xs font-normal text-slate-600">
                      {PRICING_UNIT_LABELS[pricing[0].unit_type]}
                    </span>
                  </p>
                )}
                <p className="text-xs text-slate-500">
                  Availability: {availability.default_capacity} capacity ·{" "}
                  {availability.available_weekdays.length} days/week (Asia/Kolkata)
                </p>
                {status === "published" && slug && (
                  <Button variant="secondary" size="sm" asChild>
                    <Link href={`/services/${slug}`} target="_blank">
                      <Eye className="size-3.5" />
                      Open Live Public Page
                    </Link>
                  </Button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              {status !== "published" && status !== "archived" && (
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  disabled={saving}
                  onClick={() => handleStatusTransition("publish")}
                >
                  {saving ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Sparkles className="size-4" />
                  )}
                  Publish Service Live
                </Button>
              )}
              {status === "published" && (
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  disabled={saving}
                  onClick={() => handleStatusTransition("unpublish")}
                >
                  Unpublish Service
                </Button>
              )}
              {status !== "archived" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  disabled={saving}
                  onClick={() => handleStatusTransition("archive")}
                >
                  Archive Service
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  disabled={saving}
                  onClick={() => handleStatusTransition("restore_draft")}
                >
                  <CheckCircle2 className="size-4" />
                  Restore to Draft
                </Button>
              )}
            </div>
            {galleryImgs.length === 0 && (
              <p className="text-[11px] text-slate-400">
                Upload multiple photos to reorder, set your cover image, or preview fullscreen.
              </p>
            )}
            {previewUrl && (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
                onClick={() => setPreviewUrl(null)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt={title || "Service preview"}
                  className="max-h-[85vh] max-w-full rounded-2xl object-contain"
                />
              </div>
            )}
          </div>
        )}

        {/* Footer Controls */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={step === 1 || saving}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
          >
            <ArrowLeft className="size-3.5" />
            Previous
          </Button>

          <div className="flex flex-wrap gap-2">
            {step >= 2 && step <= 5 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={() => handleSaveStep()}
              >
                {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                Save Draft
              </Button>
            )}
            {step < 6 && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={saving}
                onClick={() => handleSaveStep(step + 1)}
              >
                {saving && <Loader2 className="size-3.5 animate-spin" />}
                Continue
                <ArrowRight className="size-3.5" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
