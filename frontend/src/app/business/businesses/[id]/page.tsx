"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  Eye,
  FileText,
  History,
  Loader2,
  Pencil,
  Upload,
} from "lucide-react";

import {
  BusinessGuardShell,
  type BusinessSessionContextValue,
} from "@/components/business/BusinessGuardShell";
import { BusinessPublicProfileEditor } from "@/components/business/BusinessPublicProfileEditor";
import {
  BusinessStatusBadge,
  formatOwnershipType,
} from "@/components/business/BusinessStatusBadge";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { fetchOwnedBusinessDetail } from "@/services/business.service";
import { requestSignedDocumentUrl, uploadMediaAsset } from "@/services/storage.service";
import type { BusinessOwnerDetail } from "@/types/api";

function BusinessDetailContent({
  accessToken,
  businessId,
}: BusinessSessionContextValue & { businessId: string }) {
  const { toast } = useToast();
  const [detail, setDetail] = useState<BusinessOwnerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [previewingAssetId, setPreviewingAssetId] = useState<string | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchOwnedBusinessDetail(accessToken, businessId);
      setDetail(res.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load business application.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, businessId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handlePreviewPrivateDoc = async (assetId: string | null | undefined) => {
    if (!assetId) return;
    setPreviewingAssetId(assetId);
    try {
      const res = await requestSignedDocumentUrl(accessToken, assetId);
      window.open(res.data.access_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not generate private document link.");
    } finally {
      setPreviewingAssetId(null);
    }
  };

  const handleUploadDoc = async (
    file: File | undefined,
    req: BusinessOwnerDetail["document_requirements"][number]
  ) => {
    if (!file || !detail) return;
    setUploadingKey(req.requirement_key);
    setUploadPercent(0);
    setErrorMsg(null);
    try {
      await uploadMediaAsset(accessToken, {
        scope: "business_document",
        file,
        businessId: detail.id,
        documentType: req.document_type,
        categoryId: req.category_id ?? undefined,
        documentLabel: req.label,
        onProgress: setUploadPercent,
      });
      await loadDetail();
      toast({
        title: "Document uploaded",
        description: `${file.name} attached to ${detail.registration_ref}.`,
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Document upload failed.");
    } finally {
      setUploadingKey(null);
      setUploadPercent(0);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
        <Loader2 className="size-4 animate-spin text-[#126B45]" />
        Loading business details...
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="space-y-4">
        <Button variant="secondary" size="sm" asChild>
          <Link href="/business/businesses">
            <ArrowLeft className="size-3.5" />
            Back to My Businesses
          </Link>
        </Button>
        <ErrorState
          title="Application not found"
          message={errorMsg ?? "Business application could not be loaded."}
        />
      </div>
    );
  }

  const canEdit =
    detail.application_status === "draft" ||
    detail.application_status === "correction_required";

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title={detail.business_name}
        description={`${formatOwnershipType(detail.ownership_type)} · Version v${detail.current_version}`}
        meta={
          <>
            <Badge variant="coastal">{detail.registration_ref}</Badge>
            <BusinessStatusBadge status={detail.application_status} />
            <Badge variant="neutral">Visibility: {detail.publication_status}</Badge>
          </>
        }
        actions={
          <>
            <Button variant="secondary" size="sm" asChild>
              <Link href="/business/businesses">
                <ArrowLeft className="size-3.5" />
                Back
              </Link>
            </Button>
            {detail.application_status === "approved" &&
              detail.publication_status === "published" && (
                <Button variant="secondary" size="sm" asChild>
                  <Link href={`/businesses/${detail.slug}`} target="_blank">
                    Public Listing
                    <ExternalLink className="size-3.5" />
                  </Link>
                </Button>
              )}
            {canEdit && (
              <Button variant="primary" size="sm" asChild>
                <Link href={`/business/businesses/${detail.id}/edit`}>
                  <Pencil className="size-3.5" />
                  {detail.application_status === "correction_required"
                    ? "Fix & Resubmit"
                    : "Edit Draft"}
                </Link>
              </Button>
            )}
          </>
        }
      />

      {detail.last_decision_reason && (
        <div className="flex items-start gap-2.5 rounded-xl border border-orange-200 bg-orange-50 p-4 text-xs text-slate-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-orange-600" />
          <div>
            <p className="font-semibold">Administrator Review Note</p>
            <p className="mt-0.5 text-slate-700">{detail.last_decision_reason}</p>
          </div>
        </div>
      )}

      {errorMsg && <ErrorState title="Action Notice" message={errorMsg} />}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Profile, Categories, Media, Documents */}
        <div className="space-y-5 lg:col-span-8">
          <BusinessPublicProfileEditor
            accessToken={accessToken}
            business={detail}
            onSaved={setDetail}
          />
          <DashboardPanel title="Business & Location Summary">
            <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold text-slate-400 uppercase">Contact</p>
                <p className="text-slate-700">Email: {detail.contact_email ?? "Not set"}</p>
                <p className="text-slate-700">Phone: {detail.contact_phone ?? "Not set"}</p>
                {detail.website_url && <p className="text-slate-700">Web: {detail.website_url}</p>}
              </div>
              <div className="space-y-1">
                <p className="text-[11px] font-semibold text-slate-400 uppercase">Location</p>
                <p className="text-slate-700">
                  {detail.location.address_line_1 || "Address pending"}
                </p>
                <p className="text-slate-700">
                  {[
                    detail.location.locality,
                    detail.location.taluk_name,
                    detail.location.district_name,
                    detail.location.postal_code,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </div>
              {detail.description && (
                <div className="border-t border-slate-100 pt-3 sm:col-span-2">
                  <p className="text-[11px] font-semibold text-slate-400 uppercase">Description</p>
                  <p className="mt-1 leading-relaxed text-slate-700">{detail.description}</p>
                </div>
              )}
            </div>
          </DashboardPanel>

          {detail.categories.length > 0 && (
            <DashboardPanel title={`Selected Categories (${detail.categories.length})`}>
              <div className="space-y-3">
                {detail.categories.map((cat) => (
                  <div key={cat.category_id} className="rounded-lg border border-slate-200 p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">{cat.category_name}</span>
                        {cat.is_primary && <Badge variant="gold">Primary</Badge>}
                      </div>
                      <BusinessStatusBadge status={cat.verification_status} />
                    </div>
                    {cat.decision_reason && (
                      <p className="mt-1.5 text-orange-700">Feedback: {cat.decision_reason}</p>
                    )}
                    {Object.keys(cat.details).length > 0 && (
                      <dl className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {Object.entries(cat.details).map(([k, v]) => (
                          <div key={k} className="rounded-md bg-slate-50 px-2.5 py-1.5">
                            <dt className="text-[11px] font-medium text-slate-500 capitalize">
                              {k.replace(/_/g, " ")}
                            </dt>
                            <dd className="text-slate-800">
                              {Array.isArray(v) ? v.join(", ") : String(v)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                ))}
              </div>
            </DashboardPanel>
          )}

          {/* Manage Documents */}
          <div id="documents">
            <DashboardPanel
              title={`Verification Documents (${detail.documents.length})`}
              description="Private documents reviewed by administrators. Upload new versions while editing or fixing corrections."
            >
              {canEdit && detail.document_requirements.length > 0 && (
                <div className="mb-4 space-y-2">
                  {detail.document_requirements.map((req) => {
                    const latest = detail.documents.find(
                      (d) => d.document_type === req.document_type
                    );
                    return (
                      <div
                        key={`${req.category_slug}-${req.requirement_key}`}
                        className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs sm:flex-row sm:items-center"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-900">{req.label}</span>
                            <Badge variant={req.is_required ? "sunset" : "neutral"}>
                              {req.is_required ? "Required" : "Optional"}
                            </Badge>
                            {latest && <BusinessStatusBadge status={latest.verification_status} />}
                          </div>
                          <p className="mt-0.5 text-slate-500">{req.description}</p>
                        </div>
                        <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[#126B45] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#064E3B]">
                          <Upload className="size-3.5" />
                          {uploadingKey === req.requirement_key
                            ? `${uploadPercent}%`
                            : latest
                              ? "Upload New Version"
                              : "Upload"}
                          <input
                            type="file"
                            accept="application/pdf,image/jpeg,image/png"
                            className="sr-only"
                            disabled={Boolean(uploadingKey)}
                            onChange={(e) => handleUploadDoc(e.target.files?.[0], req)}
                          />
                        </label>
                      </div>
                    );
                  })}
                </div>
              )}

              {detail.documents.length === 0 ? (
                <p className="text-xs text-slate-500">No verification documents uploaded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {detail.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <FileText className="size-3.5 text-[#126B45]" />
                          <span className="font-semibold text-slate-900">
                            {doc.document_label || doc.document_type}
                          </span>
                          <Badge variant="neutral">v{doc.version_number}</Badge>
                          <BusinessStatusBadge status={doc.verification_status} />
                        </div>
                        <p className="text-slate-500">{doc.filename}</p>
                        {doc.rejection_reason && (
                          <p className="text-rose-700">Reason: {doc.rejection_reason}</p>
                        )}
                      </div>
                      {doc.media_asset_id && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={previewingAssetId === doc.media_asset_id}
                          onClick={() => handlePreviewPrivateDoc(doc.media_asset_id)}
                        >
                          <Eye className="size-3.5" />
                          Preview
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </DashboardPanel>
          </div>
        </div>

        {/* Right: Media & Verification History */}
        <div className="space-y-5 lg:col-span-4">
          {detail.images.length > 0 && (
            <DashboardPanel title={`Public Media (${detail.images.length})`}>
              <div className="flex flex-wrap gap-2.5">
                {detail.images.map((img) => (
                  <a
                    key={img.id}
                    href={img.secure_url}
                    target="_blank"
                    rel="noreferrer"
                    className="overflow-hidden rounded-lg border border-slate-200"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.secure_url}
                      alt={img.alt_text ?? img.image_role}
                      className="size-16 object-cover"
                    />
                    <span className="block bg-slate-50 px-1.5 py-0.5 text-center text-[10px] font-medium text-slate-600 uppercase">
                      {img.image_role}
                    </span>
                  </a>
                ))}
              </div>
            </DashboardPanel>
          )}

          <DashboardPanel title={`Verification History (${detail.verification_history.length})`}>
            {detail.verification_history.length === 0 ? (
              <p className="text-xs text-slate-500">No submissions or review decisions yet.</p>
            ) : (
              <div className="space-y-2.5">
                {detail.verification_history.map((h) => (
                  <div key={h.id} className="rounded-lg border border-slate-200 p-2.5 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                      <History className="size-3 text-[#126B45]" />
                      <span className="capitalize">
                        {(h.decision_action ?? "update").replace(/_/g, " ")}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      {h.previous_app_status ?? h.previous_status} &rarr;{" "}
                      {h.new_app_status ?? h.new_status}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {new Date(h.reviewed_at).toLocaleString()}
                    </p>
                    {h.rejection_reason && (
                      <p className="mt-1 text-[11px] text-slate-700">
                        Feedback: {h.rejection_reason}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </DashboardPanel>
        </div>
      </div>
    </div>
  );
}

export default function BusinessDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <BusinessGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Business Portal", href: "/business" },
        { label: "My Businesses", href: "/business/businesses" },
        { label: "Application Details" },
      ]}
    >
      {(ctx) => <BusinessDetailContent {...ctx} businessId={id} />}
    </BusinessGuardShell>
  );
}
