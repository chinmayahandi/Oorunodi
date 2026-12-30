"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CircleAlert,
  Eye,
  FileCheck2,
  ImagePlus,
  Loader2,
  Save,
  Send,
  Upload,
} from "lucide-react";

import { BusinessStatusBadge } from "@/components/business/BusinessStatusBadge";
import { DynamicCategoryFields } from "@/components/business/DynamicCategoryFields";
import { ErrorState } from "@/components/common/ErrorState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { isValidEmail, isValidPhone } from "@/lib/auth-validation";
import { cn } from "@/lib/utils";
import {
  createBusinessDraft,
  fetchAllDistrictOptions,
  fetchCategoryFormSchemas,
  fetchOwnedBusinessDetail,
  fetchTalukOptions,
  submitBusinessApplication,
  updateBusinessDraft,
} from "@/services/business.service";
import { requestSignedDocumentUrl, uploadMediaAsset } from "@/services/storage.service";
import type {
  BusinessOwnerDetail,
  CategoryDocumentRequirement,
  CategoryFormConfig,
  OwnershipType,
} from "@/types/api";
import type { PublicDistrictSummary, PublicTalukItem } from "@/types/public";

const STEPS = [
  { id: 1, label: "Business Info" },
  { id: 2, label: "Categories" },
  { id: 3, label: "Location" },
  { id: 4, label: "Category Details" },
  { id: 5, label: "Media & Docs" },
  { id: 6, label: "Review & Submit" },
] as const;

const OWNERSHIP_OPTIONS: Array<{ value: OwnershipType; label: string }> = [
  { value: "sole_proprietorship", label: "Sole Proprietorship" },
  { value: "partnership", label: "Partnership Firm" },
  { value: "llp", label: "Limited Liability Partnership (LLP)" },
  { value: "private_limited", label: "Private Limited Company" },
  { value: "cooperative", label: "Cooperative Society" },
  { value: "trust_ngo", label: "Trust / Cultural Organization" },
  { value: "individual_operator", label: "Individual Licensed Operator" },
];

export interface BusinessRegistrationWizardProps {
  accessToken: string;
  initialBusiness?: BusinessOwnerDetail | null;
  defaultContactEmail?: string;
  onSaved?: (detail: BusinessOwnerDetail) => void;
  onSubmitted?: (detail: BusinessOwnerDetail) => void;
  onCancel?: () => void;
}

export function BusinessRegistrationWizard({
  accessToken,
  initialBusiness = null,
  defaultContactEmail = "",
  onSaved,
  onSubmitted,
  onCancel,
}: BusinessRegistrationWizardProps) {
  const { toast } = useToast();

  const [step, setStep] = useState<number>(1);
  const [business, setBusiness] = useState<BusinessOwnerDetail | null>(initialBusiness);
  const [categoriesConfig, setCategoriesConfig] = useState<CategoryFormConfig[]>([]);
  const [districts, setDistricts] = useState<PublicDistrictSummary[]>([]);
  const [taluks, setTaluks] = useState<PublicTalukItem[]>([]);
  const [loadingRefData, setLoadingRefData] = useState(true);

  // Step 1: Business info
  const [businessName, setBusinessName] = useState(initialBusiness?.business_name ?? "");
  const [ownershipType, setOwnershipType] = useState<OwnershipType | "">(
    initialBusiness?.ownership_type ?? ""
  );
  const [description, setDescription] = useState(initialBusiness?.description ?? "");
  const [contactEmail, setContactEmail] = useState(
    initialBusiness?.contact_email ?? defaultContactEmail
  );
  const [contactPhone, setContactPhone] = useState(initialBusiness?.contact_phone ?? "");
  const [alternatePhone, setAlternatePhone] = useState(initialBusiness?.alternate_phone ?? "");
  const [websiteUrl, setWebsiteUrl] = useState(initialBusiness?.website_url ?? "");

  // Step 2 & 4: Categories + dynamic per-category details
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>(
    initialBusiness?.categories.map((c) => c.category_slug) ?? []
  );
  const [primarySlug, setPrimarySlug] = useState<string>(
    initialBusiness?.categories.find((c) => c.is_primary)?.category_slug ??
      initialBusiness?.categories[0]?.category_slug ??
      ""
  );
  const [categoryDetailsMap, setCategoryDetailsMap] = useState<
    Record<string, Record<string, unknown>>
  >(() => {
    const map: Record<string, Record<string, unknown>> = {};
    for (const c of initialBusiness?.categories ?? []) {
      map[c.category_slug] = c.details ?? {};
    }
    return map;
  });

  // Step 3: Location
  const [districtId, setDistrictId] = useState(initialBusiness?.location.district_id ?? "");
  const [talukId, setTalukId] = useState(initialBusiness?.location.taluk_id ?? "");
  const [locality, setLocality] = useState(initialBusiness?.location.locality ?? "");
  const [addressLine1, setAddressLine1] = useState(
    initialBusiness?.location.address_line_1 ?? ""
  );
  const [addressLine2, setAddressLine2] = useState(
    initialBusiness?.location.address_line_2 ?? ""
  );
  const [postalCode, setPostalCode] = useState(initialBusiness?.location.postal_code ?? "");

  // Step 6: Submission note
  const [submissionNotes, setSubmissionNotes] = useState("");

  // Working states
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [uploadPercent, setUploadPercent] = useState<number>(0);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingRefData(true);
    Promise.all([fetchCategoryFormSchemas(), fetchAllDistrictOptions()])
      .then(([catRes, distList]) => {
        if (!active) return;
        setCategoriesConfig(catRes.data);
        setDistricts(distList);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : "Could not load form reference data.");
      })
      .finally(() => {
        if (active) setLoadingRefData(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!districtId) {
      setTaluks([]);
      setTalukId("");
      return;
    }
    let active = true;
    fetchTalukOptions(districtId)
      .then((rows) => {
        if (!active) return;
        setTaluks(rows);
        setTalukId((prev) => (prev && !rows.some((r) => r.id === prev) ? "" : prev));
      })
      .catch(() => {
        if (active) setTaluks([]);
      });
    return () => {
      active = false;
    };
  }, [districtId]);

  const selectedCategoryConfigs = useMemo(
    () => categoriesConfig.filter((c) => selectedSlugs.includes(c.slug)),
    [categoriesConfig, selectedSlugs]
  );

  const documentRequirements = useMemo(() => {
    const reqs: CategoryDocumentRequirement[] = [];
    const seen = new Set<string>();
    for (const cat of selectedCategoryConfigs) {
      for (const req of cat.document_requirements) {
        const dedupKey = `${req.document_type}:${req.label}`;
        if (!seen.has(dedupKey)) {
          seen.add(dedupKey);
          reqs.push(req);
        }
      }
    }
    return reqs;
  }, [selectedCategoryConfigs]);

  const readiness = useMemo(() => {
    const descLen = description.trim().length;
    const step1Ok =
      businessName.trim().length >= 2 &&
      Boolean(ownershipType) &&
      descLen >= 20 &&
      isValidEmail(contactEmail.trim()) &&
      isValidPhone(contactPhone, true);

    const step2Ok = selectedSlugs.length > 0;
    const step3Ok =
      Boolean(districtId) &&
      locality.trim().length >= 2 &&
      addressLine1.trim().length >= 3 &&
      /^[0-9]{6}$/.test(postalCode.trim());

    const requiredDocs = documentRequirements.filter((r) => r.is_required);
    const docsOk = requiredDocs.every((req) =>
      (business?.documents ?? []).some(
        (d) => d.document_type === req.document_type && d.verification_status !== "rejected"
      )
    );

    return {
      step1Ok,
      step2Ok,
      step3Ok,
      docsOk,
      requiredDocCount: requiredDocs.length,
    };
  }, [
    businessName,
    ownershipType,
    description,
    contactEmail,
    contactPhone,
    selectedSlugs,
    districtId,
    locality,
    addressLine1,
    postalCode,
    documentRequirements,
    business?.documents,
  ]);

  const toggleCategory = (slug: string) => {
    setSelectedSlugs((prev) => {
      if (prev.includes(slug)) {
        const next = prev.filter((s) => s !== slug);
        if (primarySlug === slug) setPrimarySlug(next[0] ?? "");
        return next;
      }
      const next = [...prev, slug];
      if (!primarySlug) setPrimarySlug(slug);
      return next;
    });
  };

  const buildDraftPayload = () => ({
    business_name: businessName.trim(),
    ownership_type: ownershipType || null,
    description: description.trim() || null,
    contact_email: contactEmail.trim() || null,
    contact_phone: contactPhone.trim() || null,
    alternate_phone: alternatePhone.trim() || null,
    website_url: websiteUrl.trim() || null,
    location: {
      district_id: districtId || null,
      taluk_id: talukId || null,
      locality: locality.trim(),
      address_line_1: addressLine1.trim(),
      address_line_2: addressLine2.trim() || null,
      postal_code: postalCode.trim(),
    },
    categories: selectedSlugs.map((slug, idx) => ({
      category_slug: slug,
      is_primary: primarySlug ? slug === primarySlug : idx === 0,
      details: categoryDetailsMap[slug] ?? {},
    })),
  });

  const validateForStepAdvance = (currentStep: number, targetStep: number): string | null => {
    if (targetStep <= currentStep) return null;

    if (currentStep === 1 || targetStep >= 2) {
      if (businessName.trim().length < 2) {
        return "Enter a valid business name (at least 2 characters).";
      }
      if (targetStep >= 2 && currentStep === 1) {
        if (!ownershipType) return "Select an ownership structure.";
        if (description.trim().length < 20) {
          return `Business description must be at least 20 characters (currently ${description.trim().length}).`;
        }
        if (!isValidEmail(contactEmail.trim())) {
          return "Enter a valid business contact email address.";
        }
        if (!isValidPhone(contactPhone, true)) {
          return "Enter a valid primary contact phone number (10–15 digits).";
        }
      }
    }

    if ((currentStep === 2 || targetStep >= 3) && selectedSlugs.length === 0) {
      return "Select at least one Karnataka tourism category.";
    }

    if (currentStep === 3 || targetStep >= 4) {
      if (!districtId) return "Select your Karnataka district.";
      if (currentStep === 3 && targetStep >= 4) {
        if (locality.trim().length < 2) return "Enter your locality, town, or village.";
        if (addressLine1.trim().length < 3) return "Enter your street, building, or estate address.";
        if (!/^[0-9]{6}$/.test(postalCode.trim())) {
          return "Enter a valid 6-digit Karnataka PIN code.";
        }
      } else if (postalCode.trim() && !/^[0-9]{6}$/.test(postalCode.trim())) {
        return "PIN code must be 6 digits.";
      }
    }

    return null;
  };

  const persistDraft = async (silentToast = false): Promise<BusinessOwnerDetail | null> => {
    setErrorMsg(null);
    if (businessName.trim().length < 2) {
      setErrorMsg("Business name must be at least 2 characters before saving.");
      return null;
    }
    if (contactEmail.trim() && !isValidEmail(contactEmail.trim())) {
      setErrorMsg("Enter a valid contact email before saving.");
      return null;
    }
    if (contactPhone.trim() && !isValidPhone(contactPhone, true)) {
      setErrorMsg("Primary contact phone must be 10–15 digits.");
      return null;
    }
    setSaving(true);
    try {
      const payload = buildDraftPayload();
      const res = business
        ? await updateBusinessDraft(accessToken, business.id, payload)
        : await createBusinessDraft(accessToken, payload);
      setBusiness(res.data);
      onSaved?.(res.data);
      if (!silentToast) {
        toast({
          title: "Draft saved",
          description: `${res.data.business_name} (${res.data.registration_ref}) saved.`,
          variant: "success",
        });
      }
      return res.data;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not save business draft.";
      setErrorMsg(msg);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleGoToStep = async (nextStep: number) => {
    const validationErr = validateForStepAdvance(step, nextStep);
    if (validationErr) {
      setErrorMsg(validationErr);
      return;
    }
    if (nextStep > step) {
      // Save draft silently when stepping into Media & Docs (needs business UUID) or Review
      if (nextStep >= 5) {
        const saved = await persistDraft(true);
        if (!saved) return;
      }
    }
    setErrorMsg(null);
    setStep(nextStep);
  };

  const handleMediaOrDocUpload = async (
    file: File | undefined,
    options: {
      scope: "business_profile" | "business_cover" | "business_gallery" | "business_document";
      key: string;
      documentType?:
        | "registration"
        | "identity"
        | "licence"
        | "tax_registration"
        | "permit"
        | "safety_certificate"
        | "other";
      categoryId?: string;
      documentLabel?: string;
    }
  ) => {
    if (!file) return;
    setErrorMsg(null);
    let targetBiz = business;
    if (!targetBiz) {
      targetBiz = await persistDraft(true);
      if (!targetBiz) return;
    }

    setUploadingKey(options.key);
    setUploadPercent(0);
    try {
      await uploadMediaAsset(accessToken, {
        scope: options.scope,
        file,
        businessId: targetBiz.id,
        documentType: options.documentType,
        categoryId: options.categoryId,
        documentLabel: options.documentLabel,
        onProgress: setUploadPercent,
      });
      const refreshed = await fetchOwnedBusinessDetail(accessToken, targetBiz.id);
      setBusiness(refreshed.data);
      onSaved?.(refreshed.data);
      toast({
        title: "Upload complete",
        description: `${file.name} uploaded securely.`,
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "File upload failed.");
    } finally {
      setUploadingKey(null);
      setUploadPercent(0);
    }
  };

  const handlePreviewPrivateDoc = async (assetId: string | null | undefined) => {
    if (!assetId) {
      setErrorMsg("Private document reference is unavailable for preview.");
      return;
    }
    setPreviewingId(assetId);
    try {
      const res = await requestSignedDocumentUrl(accessToken, assetId);
      window.open(res.data.access_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not open secure document preview.");
    } finally {
      setPreviewingId(null);
    }
  };

  const handleSubmitApplication = async () => {
    setErrorMsg(null);
    const saved = await persistDraft(true);
    if (!saved) return;

    setSubmitting(true);
    try {
      const res = await submitBusinessApplication(accessToken, saved.id, submissionNotes);
      setBusiness(res.data);
      toast({
        title:
          saved.application_status === "correction_required"
            ? "Resubmission sent"
            : "Application submitted",
        description: `${res.data.business_name} (${res.data.registration_ref}) is queued for review.`,
        variant: "success",
      });
      onSubmitted?.(res.data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Complete all required fields, category details, and documents before submitting."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingRefData) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
        <Loader2 className="size-4 animate-spin text-[#126B45]" />
        Loading Karnataka districts and category schemas...
      </div>
    );
  }

  const logoImg = business?.images.find((i) => i.image_role === "profile");
  const coverImg = business?.images.find((i) => i.image_role === "cover");
  const galleryImgs = business?.images.filter((i) => i.image_role === "gallery") ?? [];
  const isResubmit = business?.application_status === "correction_required";
  const descTrimmedLen = description.trim().length;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      {/* Header & Actions */}
      <div className="border-b border-slate-100 px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                {business ? business.business_name : "New Business Registration"}
              </h2>
              {business && (
                <>
                  <Badge variant="coastal">{business.registration_ref}</Badge>
                  <BusinessStatusBadge status={business.application_status} />
                </>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Step {step} of {STEPS.length}: {STEPS[step - 1]?.label} · Save as draft anytime before
              submitting.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => persistDraft(false)}
              disabled={saving}
            >
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
              Save Draft
            </Button>
            {onCancel && (
              <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
                Cancel
              </Button>
            )}
          </div>
        </div>

        {/* Clean Progress Stepper */}
        <nav aria-label="Registration steps" className="mt-4">
          <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
            {STEPS.map((s) => {
              const active = s.id === step;
              const completed = s.id < step;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => handleGoToStep(s.id)}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors",
                      active
                        ? "border-[#126B45] bg-[#126B45] text-white"
                        : completed
                          ? "border-[#126B45]/30 bg-[#126B45]/10 text-[#064E3B] hover:bg-[#126B45]/15"
                          : "border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100"
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                        active
                          ? "bg-white/20 text-white"
                          : completed
                            ? "bg-[#126B45] text-white"
                            : "bg-slate-200 text-slate-700"
                      )}
                    >
                      {completed ? <Check className="size-3" /> : s.id}
                    </span>
                    <span className="truncate">{s.label}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      </div>

      {/* Form Body */}
      <div key={step} className="oon-step-enter space-y-5 p-5 sm:p-6">
        {isResubmit && business?.last_decision_reason && (
          <div className="flex items-start gap-2.5 rounded-lg border border-orange-200 bg-orange-50 p-3.5 text-xs text-slate-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-orange-600" />
            <div>
              <p className="font-semibold">Administrator Correction Feedback</p>
              <p className="mt-0.5 text-slate-700">{business.last_decision_reason}</p>
            </div>
          </div>
        )}

        {errorMsg && <ErrorState title="Check Application Details" message={errorMsg} />}

        {/* Step 1: Business Information */}
        {step === 1 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="biz-name">Registered / Public Business Name *</Label>
              <Input
                id="biz-name"
                placeholder="e.g., Coorg Heritage Estate Homestay"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="biz-ownership">Ownership Structure *</Label>
              <select
                id="biz-ownership"
                value={ownershipType}
                onChange={(e) => setOwnershipType(e.target.value as OwnershipType | "")}
                className="flex h-10 w-full rounded-xl border border-input bg-white px-3 text-sm text-ink focus:border-[#126B45] focus:outline-none"
              >
                <option value="">Select ownership type</option>
                {OWNERSHIP_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="biz-desc">Business Description *</Label>
                <span
                  className={cn(
                    "text-[11px] font-medium",
                    descTrimmedLen >= 20 ? "text-[#126B45]" : "text-slate-500"
                  )}
                >
                  {descTrimmedLen}/20 min characters
                </span>
              </div>
              <Textarea
                id="biz-desc"
                rows={4}
                placeholder="Describe your local Karnataka tourism offering, hospitality standards, and visitor experience (at least 20 characters)."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="biz-email">Business Contact Email *</Label>
              <Input
                id="biz-email"
                type="email"
                placeholder="contact@yourbusiness.in"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="biz-phone">Primary Contact Phone *</Label>
              <Input
                id="biz-phone"
                placeholder="+919876543210"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="biz-alt-phone">Alternate Phone (optional)</Label>
              <Input
                id="biz-alt-phone"
                placeholder="+918023456789"
                value={alternatePhone}
                onChange={(e) => setAlternatePhone(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="biz-web">Official Website (optional)</Label>
              <Input
                id="biz-web"
                placeholder="https://example.in"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* Step 2: Category Selection */}
        {step === 2 && (
          <div className="space-y-3">
            <p className="text-xs text-slate-600">
              Select one or more Karnataka tourism categories that apply to your business. Each
              category is reviewed independently.
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {categoriesConfig.map((cat) => {
                const checked = selectedSlugs.includes(cat.slug);
                const isPrimary = primarySlug === cat.slug;
                return (
                  <div
                    key={cat.id}
                    className={cn(
                      "flex flex-col justify-between rounded-xl border p-3.5 transition-colors",
                      checked ? "border-[#126B45] bg-[#126B45]/5" : "border-slate-200 bg-white"
                    )}
                  >
                    <label className="flex cursor-pointer items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCategory(cat.slug)}
                        className="mt-1 size-4 accent-[#126B45]"
                      />
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{cat.name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{cat.description}</p>
                      </div>
                    </label>
                    {checked && (
                      <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2">
                        <span className="text-[11px] font-medium text-[#126B45]">
                          {cat.document_requirements.filter((r) => r.is_required).length} required
                          doc(s)
                        </span>
                        <button
                          type="button"
                          onClick={() => setPrimarySlug(cat.slug)}
                          className={cn(
                            "cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-semibold",
                            isPrimary
                              ? "bg-[#126B45] text-white"
                              : "border border-slate-200 text-slate-600 hover:text-slate-900"
                          )}
                        >
                          {isPrimary ? "Primary Category" : "Set Primary"}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 3: Karnataka Location */}
        {step === 3 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="loc-district">Karnataka District *</Label>
              <select
                id="loc-district"
                value={districtId}
                onChange={(e) => setDistrictId(e.target.value)}
                className="flex h-10 w-full rounded-xl border border-input bg-white px-3 text-sm text-ink focus:border-[#126B45] focus:outline-none"
              >
                <option value="">Select Karnataka district</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="loc-taluk">Taluk (optional)</Label>
              <select
                id="loc-taluk"
                value={talukId}
                disabled={!districtId || taluks.length === 0}
                onChange={(e) => setTalukId(e.target.value)}
                className="flex h-10 w-full rounded-xl border border-input bg-white px-3 text-sm text-ink disabled:bg-slate-100 focus:border-[#126B45] focus:outline-none"
              >
                <option value="">
                  {taluks.length === 0 ? "Select district / optional" : "Select taluk"}
                </option>
                {taluks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="loc-locality">Locality / Town / Village *</Label>
              <Input
                id="loc-locality"
                placeholder="e.g., Madikeri, Hampi, Gokarna"
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="loc-pin">Karnataka PIN Code (6 digits) *</Label>
              <Input
                id="loc-pin"
                maxLength={6}
                placeholder="571201"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, ""))}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="loc-addr1">Street / Estate / Building Address *</Label>
              <Input
                id="loc-addr1"
                placeholder="Building number, road name, landmark"
                value={addressLine1}
                onChange={(e) => setAddressLine1(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="loc-addr2">Address Line 2 (optional)</Label>
              <Input
                id="loc-addr2"
                placeholder="Additional directions or post office"
                value={addressLine2}
                onChange={(e) => setAddressLine2(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* Step 4: Dynamic Category-Specific Forms */}
        {step === 4 && (
          <div className="space-y-4">
            {selectedCategoryConfigs.map((cat) => (
              <DynamicCategoryFields
                key={cat.slug}
                categorySlug={cat.slug}
                categoryName={cat.name}
                details={categoryDetailsMap[cat.slug] ?? {}}
                onChange={(nextDetails) =>
                  setCategoryDetailsMap((prev) => ({ ...prev, [cat.slug]: nextDetails }))
                }
              />
            ))}
          </div>
        )}

        {/* Step 5: Business Media & Private Verification Documents */}
        {step === 5 && (
          <div className="space-y-6">
            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Public Business Media (Logo, Cover &amp; Gallery)
                </h3>
                <p className="text-xs text-slate-500">
                  JPEG, PNG, or WEBP up to 10 MB. Stored securely under{" "}
                  <code className="font-mono text-slate-700">
                    oorunodi/businesses/{business?.id ?? "..."}/
                  </code>
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {/* Logo */}
                <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5">
                  <p className="text-xs font-semibold text-slate-900">Business Logo</p>
                  {logoImg ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoImg.secure_url}
                      alt="Business Logo"
                      className="size-20 rounded-lg border border-slate-200 object-cover"
                    />
                  ) : (
                    <div className="flex size-20 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-400">
                      No logo
                    </div>
                  )}
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50">
                    <ImagePlus className="size-3.5 text-[#126B45]" />
                    {uploadingKey === "logo" ? `Uploading ${uploadPercent}%` : "Upload Logo"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      disabled={Boolean(uploadingKey)}
                      onChange={(e) =>
                        handleMediaOrDocUpload(e.target.files?.[0], {
                          scope: "business_profile",
                          key: "logo",
                        })
                      }
                    />
                  </label>
                </div>

                {/* Cover */}
                <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5">
                  <p className="text-xs font-semibold text-slate-900">Cover Photograph</p>
                  {coverImg ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={coverImg.secure_url}
                      alt="Business Cover"
                      className="h-20 w-full rounded-lg border border-slate-200 object-cover"
                    />
                  ) : (
                    <div className="flex h-20 w-full items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-400">
                      No cover uploaded
                    </div>
                  )}
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50">
                    <ImagePlus className="size-3.5 text-[#126B45]" />
                    {uploadingKey === "cover" ? `Uploading ${uploadPercent}%` : "Upload Cover"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      disabled={Boolean(uploadingKey)}
                      onChange={(e) =>
                        handleMediaOrDocUpload(e.target.files?.[0], {
                          scope: "business_cover",
                          key: "cover",
                        })
                      }
                    />
                  </label>
                </div>

                {/* Gallery */}
                <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5">
                  <p className="text-xs font-semibold text-slate-900">
                    Gallery Photos ({galleryImgs.length})
                  </p>
                  <div className="flex h-20 items-center gap-2 overflow-x-auto">
                    {galleryImgs.length > 0 ? (
                      galleryImgs.map((g) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={g.id}
                          src={g.secure_url}
                          alt={g.alt_text ?? "Gallery"}
                          className="size-16 shrink-0 rounded-lg border border-slate-200 object-cover"
                        />
                      ))
                    ) : (
                      <span className="text-xs text-slate-400">Optional gallery photos</span>
                    )}
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50">
                    <ImagePlus className="size-3.5 text-[#126B45]" />
                    {uploadingKey === "gallery" ? `Uploading ${uploadPercent}%` : "Add Photo"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      disabled={Boolean(uploadingKey)}
                      onChange={(e) =>
                        handleMediaOrDocUpload(e.target.files?.[0], {
                          scope: "business_gallery",
                          key: "gallery",
                        })
                      }
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="space-y-3 border-t border-slate-200 pt-5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Private Verification Documents
                </h3>
                <p className="text-xs text-slate-500">
                  PDF, JPEG, or PNG up to 10 MB. Stored privately for authenticated administrator
                  review only.
                </p>
              </div>

              <div className="space-y-2.5">
                {documentRequirements.map((req) => {
                  const matchingDocs = (business?.documents ?? []).filter(
                    (d) => d.document_type === req.document_type
                  );
                  const latestDoc = matchingDocs[0];
                  const uploadKey = `doc-${req.requirement_key}`;

                  return (
                    <div
                      key={`${req.category_slug}-${req.requirement_key}`}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-slate-900">{req.label}</span>
                          <Badge variant={req.is_required ? "sunset" : "neutral"}>
                            {req.is_required ? "Required" : "Optional"}
                          </Badge>
                          {latestDoc && <BusinessStatusBadge status={latestDoc.verification_status} />}
                        </div>
                        <p className="text-xs text-slate-500">{req.description}</p>
                        {latestDoc && (
                          <p className="text-xs font-medium text-[#126B45]">
                            Attached: {latestDoc.filename} (v{latestDoc.version_number})
                            {latestDoc.rejection_reason
                              ? ` — Rejected: ${latestDoc.rejection_reason}`
                              : ""}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {latestDoc?.media_asset_id && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={previewingId === latestDoc.media_asset_id}
                            onClick={() => handlePreviewPrivateDoc(latestDoc.media_asset_id)}
                          >
                            {previewingId === latestDoc.media_asset_id ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Eye className="size-3.5" />
                            )}
                            Preview
                          </Button>
                        )}
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#126B45] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#064E3B]">
                          <Upload className="size-3.5" />
                          {uploadingKey === uploadKey
                            ? `${uploadPercent}%`
                            : latestDoc
                              ? "Upload New Version"
                              : "Upload"}
                          <input
                            type="file"
                            accept="application/pdf,image/jpeg,image/png"
                            className="sr-only"
                            disabled={Boolean(uploadingKey)}
                            onChange={(e) =>
                              handleMediaOrDocUpload(e.target.files?.[0], {
                                scope: "business_document",
                                key: uploadKey,
                                documentType: req.document_type,
                                categoryId: req.category_id ?? undefined,
                                documentLabel: req.label,
                              })
                            }
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Step 6: Review & Submit */}
        {step === 6 && (
          <div className="space-y-5">
            {/* Readiness Checklist */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <p className="mb-2.5 text-xs font-semibold text-slate-900">
                Pre-Submission Readiness Check
              </p>
              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: "Business Info", ok: readiness.step1Ok, go: 1 },
                  { label: "Categories", ok: readiness.step2Ok, go: 2 },
                  { label: "Location & PIN", ok: readiness.step3Ok, go: 3 },
                  {
                    label: `Required Docs (${readiness.requiredDocCount})`,
                    ok: readiness.docsOk,
                    go: 5,
                  },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleGoToStep(item.go)}
                    className={cn(
                      "flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors",
                      item.ok
                        ? "border-emerald-200 bg-emerald-50/60 text-emerald-900"
                        : "border-amber-200 bg-amber-50 text-amber-950 hover:bg-amber-100"
                    )}
                  >
                    <span className="font-medium">{item.label}</span>
                    {item.ok ? (
                      <CheckCircle2 className="size-3.5 text-[#126B45]" />
                    ) : (
                      <CircleAlert className="size-3.5 text-amber-600" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 p-4 text-xs sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-semibold text-slate-400 uppercase">Business</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">{businessName}</p>
                <p className="text-slate-500">
                  {business?.registration_ref ?? "Reference assigned on save"} ·{" "}
                  {ownershipType || "Ownership unset"}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-400 uppercase">
                  Contact &amp; Location
                </p>
                <p className="mt-1 font-medium text-slate-800">
                  {contactEmail} · {contactPhone}
                </p>
                <p className="text-slate-500">
                  {[locality, districts.find((d) => d.id === districtId)?.name, postalCode]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-400 uppercase">
                  Selected Categories ({selectedCategoryConfigs.length})
                </p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {selectedCategoryConfigs.map((c) => (
                    <Badge key={c.slug} variant="forest">
                      {c.name}
                    </Badge>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-400 uppercase">
                  Verification Documents
                </p>
                <p className="mt-1 inline-flex items-center gap-1.5 text-slate-800">
                  <FileCheck2 className="size-4 text-[#126B45]" />
                  {business?.documents.length ?? 0} private document file(s) attached
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="submit-notes">
                {isResubmit ? "Summary of Corrections Made *" : "Notes for Reviewer (optional)"}
              </Label>
              <Textarea
                id="submit-notes"
                rows={3}
                placeholder={
                  isResubmit
                    ? "Briefly note the updates and replacement documents submitted."
                    : "Optional context for the OoruNodi verification team."
                }
                value={submissionNotes}
                onChange={(e) => setSubmissionNotes(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#126B45]/25 bg-[#126B45]/5 p-4">
              <div className="flex items-start gap-2.5 text-xs text-slate-700">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#126B45]" />
                <p>
                  Once submitted, your application locks for administrator review while preserving
                  your permanent reference ID.
                </p>
              </div>
              <Button
                type="button"
                variant="primary"
                size="md"
                disabled={submitting}
                onClick={handleSubmitApplication}
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <Send className="size-4" />
                    {isResubmit ? "Resubmit Application" : "Submit for Verification"}
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        {/* Footer Navigation Controls */}
        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={step === 1}
            onClick={() => handleGoToStep(step - 1)}
          >
            <ArrowLeft className="size-3.5" />
            Previous
          </Button>
          {step < 6 && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={saving}
              onClick={() => handleGoToStep(step + 1)}
            >
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : null}
              Continue
              <ArrowRight className="size-3.5" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
