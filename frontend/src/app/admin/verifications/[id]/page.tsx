"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  Eye,
  FileText,
  History,
  Loader2,
  Lock,
  PauseCircle,
  PlayCircle,
  XCircle,
} from "lucide-react";

import {
  AdminGuardShell,
  type AdminSessionContextValue,
} from "@/components/admin/AdminGuardShell";
import {
  BusinessStatusBadge,
  formatOwnershipType,
} from "@/components/business/BusinessStatusBadge";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import {
  decideAdminCategory,
  decideAdminDocument,
  fetchAdminBusinessDetail,
  transitionAdminBusiness,
} from "@/services/admin.service";
import { requestSignedDocumentUrl } from "@/services/storage.service";
import type { AdminBusinessDetail } from "@/types/api";

function AdminApplicationReviewContent({
  accessToken,
  businessId,
}: AdminSessionContextValue & { businessId: string }) {
  const { toast } = useToast();
  const [detail, setDetail] = useState<AdminBusinessDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [previewingAssetId, setPreviewingAssetId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [decisionReason, setDecisionReason] = useState("");
  const [internalNote, setInternalNote] = useState("");

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchAdminBusinessDetail(accessToken, businessId);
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
      setErrorMsg(err instanceof Error ? err.message : "Could not generate signed preview URL.");
    } finally {
      setPreviewingAssetId(null);
    }
  };

  const handleDocDecision = async (docId: string, decision: "approved" | "rejected") => {
    if (!detail) return;
    if (decision === "rejected" && !decisionReason.trim()) {
      setErrorMsg("Provide an owner-visible rejection reason before rejecting a document.");
      return;
    }
    setActing(true);
    setErrorMsg(null);
    try {
      const res = await decideAdminDocument(accessToken, detail.id, docId, {
        decision,
        rejection_reason: decision === "rejected" ? decisionReason.trim() : undefined,
        internal_note: internalNote.trim() || undefined,
      });
      setDetail(res.data);
      toast({
        title: `Document ${decision}`,
        description: "Document verification decision recorded.",
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not record document decision.");
    } finally {
      setActing(false);
    }
  };

  const handleCategoryDecision = async (
    categoryId: string,
    decision: "approved" | "correction_required" | "rejected" | "suspended"
  ) => {
    if (!detail) return;
    if (decision !== "approved" && !decisionReason.trim()) {
      setErrorMsg("Enter a reason before requesting correction, rejecting, or suspending a category.");
      return;
    }
    setActing(true);
    setErrorMsg(null);
    try {
      const res = await decideAdminCategory(accessToken, detail.id, categoryId, {
        decision,
        reason: decisionReason.trim() || undefined,
        internal_note: internalNote.trim() || undefined,
      });
      setDetail(res.data);
      toast({
        title: "Category decision saved",
        description: `Category moved to ${decision.replace("_", " ")}.`,
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not record category decision.");
    } finally {
      setActing(false);
    }
  };

  const handleTransition = async (
    action: "start_review" | "request_correction" | "approve" | "reject" | "suspend" | "reinstate"
  ) => {
    if (!detail) return;
    if (
      (action === "request_correction" || action === "reject" || action === "suspend") &&
      !decisionReason.trim()
    ) {
      setErrorMsg("An owner-visible reason is required for corrections, rejections, and suspensions.");
      return;
    }
    setActing(true);
    setErrorMsg(null);
    try {
      const res = await transitionAdminBusiness(accessToken, detail.id, {
        action,
        reason: decisionReason.trim() || undefined,
        internal_note: internalNote.trim() || undefined,
      });
      setDetail(res.data);
      setDecisionReason("");
      setInternalNote("");
      toast({
        title: "Application updated",
        description: `Status changed to ${res.data.application_status.replace("_", " ")}.`,
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not complete verification transition.");
    } finally {
      setActing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
        <Loader2 className="size-4 animate-spin text-[#126B45]" />
        Loading business application review...
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="space-y-4">
        <Button variant="secondary" size="sm" asChild>
          <Link href="/admin/verifications">
            <ArrowLeft className="size-3.5" />
            Back to Queue
          </Link>
        </Button>
        <ErrorState
          title="Application unavailable"
          message={errorMsg ?? "Business application could not be loaded."}
        />
      </div>
    );
  }

  const isDraft = detail.application_status === "draft";
  const actionsDisabled = acting || isDraft;

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title={detail.business_name}
        description={`Owner: ${detail.owner_name ?? "Owner"} (${detail.owner_email ?? "n/a"}) · ${formatOwnershipType(detail.ownership_type)}`}
        meta={
          <>
            <Badge variant="coastal">{detail.registration_ref}</Badge>
            <BusinessStatusBadge status={detail.application_status} />
            <Badge variant="neutral">v{detail.current_version}</Badge>
            <Badge variant="neutral">Visibility: {detail.publication_status}</Badge>
          </>
        }
        actions={
          <Button variant="secondary" size="sm" asChild>
            <Link href="/admin/verifications">
              <ArrowLeft className="size-3.5" />
              Back to Queue
            </Link>
          </Button>
        }
      />

      {isDraft && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <Lock className="mt-0.5 size-4 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">Draft Application (Read-Only)</p>
            <p className="mt-0.5 text-amber-800">
              This business is still in owner draft state and has not been submitted. Administrative
              approval actions are locked until the owner completes and submits the application.
            </p>
          </div>
        </div>
      )}

      {errorMsg && <ErrorState title="Review Notice" message={errorMsg} />}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Main Inspection Column */}
        <div className="space-y-5 lg:col-span-8">
          <DashboardPanel title="Business & Location Information">
            <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold text-slate-400 uppercase">Contact Details</p>
                <p className="text-slate-700">Email: {detail.contact_email ?? "Not set"}</p>
                <p className="text-slate-700">Phone: {detail.contact_phone ?? "Not set"}</p>
                {detail.alternate_phone && (
                  <p className="text-slate-700">Alternate: {detail.alternate_phone}</p>
                )}
                {detail.website_url && (
                  <p className="text-slate-700">Website: {detail.website_url}</p>
                )}
              </div>
              <div className="space-y-1">
                <p className="text-[11px] font-semibold text-slate-400 uppercase">
                  Karnataka Address
                </p>
                <p className="text-slate-700">
                  {detail.location.address_line_1 || "Address pending"}
                </p>
                {detail.location.address_line_2 && (
                  <p className="text-slate-700">{detail.location.address_line_2}</p>
                )}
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

          {detail.images.length > 0 && (
            <DashboardPanel title={`Public Media (${detail.images.length})`}>
              <div className="flex flex-wrap gap-3">
                {detail.images.map((img) => (
                  <a
                    key={img.id}
                    href={img.secure_url}
                    target="_blank"
                    rel="noreferrer"
                    className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.secure_url}
                      alt={img.alt_text ?? img.image_role}
                      className="size-20 object-cover"
                    />
                    <span className="block border-t border-slate-200 bg-white px-2 py-0.5 text-center text-[10px] font-semibold text-slate-700 uppercase">
                      {img.image_role}
                    </span>
                  </a>
                ))}
              </div>
            </DashboardPanel>
          )}

          {/* Category Details & Category Decisions */}
          <DashboardPanel title={`Category Details & Verification (${detail.categories.length})`}>
            <div className="space-y-4">
              {detail.categories.map((cat) => (
                <div
                  key={cat.category_id}
                  className="space-y-3 rounded-lg border border-slate-200 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {cat.category_name}
                      </span>
                      {cat.is_primary && <Badge variant="gold">Primary</Badge>}
                      <BusinessStatusBadge status={cat.verification_status} />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {cat.verification_status === "approved" ? (
                        <>
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700">
                            <BadgeCheck className="size-3.5" />
                            Verified
                          </span>
                          {detail.application_status === "approved" && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={actionsDisabled}
                              onClick={() => handleCategoryDecision(cat.category_id, "suspended")}
                            >
                              Suspend
                            </Button>
                          )}
                        </>
                      ) : cat.verification_status === "suspended" ? (
                        detail.application_status === "approved" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            disabled={actionsDisabled}
                            onClick={() => handleCategoryDecision(cat.category_id, "approved")}
                          >
                            Reinstate
                          </Button>
                        )
                      ) : (
                        detail.application_status !== "rejected" && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              disabled={actionsDisabled}
                              onClick={() => handleCategoryDecision(cat.category_id, "approved")}
                            >
                              Approve
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              disabled={actionsDisabled}
                              onClick={() =>
                                handleCategoryDecision(cat.category_id, "correction_required")
                              }
                            >
                              Correction
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={actionsDisabled}
                              onClick={() => handleCategoryDecision(cat.category_id, "rejected")}
                            >
                              Reject
                            </Button>
                          </>
                        )
                      )}
                    </div>
                  </div>
                  <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                    {Object.entries(cat.details).map(([k, v]) => (
                      <div key={k} className="rounded-md bg-slate-50 px-2.5 py-1.5">
                        <dt className="text-[11px] font-medium text-slate-500 capitalize">
                          {k.replace(/_/g, " ")}
                        </dt>
                        <dd className="mt-0.5 text-slate-800">
                          {Array.isArray(v) ? v.join(", ") : String(v)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          </DashboardPanel>

          {/* Private Verification Documents */}
          <DashboardPanel title={`Private Verification Documents (${detail.documents.length})`}>
            {detail.documents.length === 0 ? (
              <p className="text-xs text-slate-500">No verification documents uploaded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {detail.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex flex-col justify-between gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-0.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <FileText className="size-3.5 text-[#126B45]" />
                        <span className="font-semibold text-slate-900">
                          {doc.document_label || doc.document_type}
                        </span>
                        <Badge variant="neutral">v{doc.version_number}</Badge>
                        <BusinessStatusBadge status={doc.verification_status} />
                      </div>
                      <p className="text-slate-500">
                        {doc.filename} ({doc.mime_type ?? doc.resource_type})
                      </p>
                      {doc.rejection_reason && (
                        <p className="text-rose-700">Reason: {doc.rejection_reason}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {doc.media_asset_id && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={previewingAssetId === doc.media_asset_id}
                          onClick={() => handlePreviewPrivateDoc(doc.media_asset_id)}
                        >
                          {previewingAssetId === doc.media_asset_id ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Eye className="size-3.5" />
                          )}
                          Preview
                        </Button>
                      )}
                      {doc.verification_status === "approved" ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="size-3.5" />
                          Verified
                        </span>
                      ) : (
                        doc.verification_status === "pending" &&
                        detail.application_status !== "approved" &&
                        detail.application_status !== "rejected" && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              disabled={actionsDisabled}
                              onClick={() => handleDocDecision(doc.id, "approved")}
                            >
                              Approve
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={actionsDisabled}
                              onClick={() => handleDocDecision(doc.id, "rejected")}
                            >
                              Reject
                            </Button>
                          </>
                        )
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </DashboardPanel>
        </div>

        {/* Sticky Decision & History Sidebar */}
        <div className="space-y-5 lg:col-span-4">
          <DashboardPanel title="Verification Decision">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="admin-reason" className="text-xs">
                  Owner-Visible Reason (required for correction / reject / suspend)
                </Label>
                <Textarea
                  id="admin-reason"
                  rows={3}
                  disabled={actionsDisabled}
                  placeholder="Clear explanation shared with the business owner..."
                  value={decisionReason}
                  onChange={(e) => setDecisionReason(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="admin-internal-note" className="text-xs">
                  Internal Admin Note (confidential)
                </Label>
                <Textarea
                  id="admin-internal-note"
                  rows={2}
                  disabled={actionsDisabled}
                  placeholder="Optional internal audit note..."
                  value={internalNote}
                  onChange={(e) => setInternalNote(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-2 pt-1">
                {detail.application_status === "submitted" && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={actionsDisabled}
                    onClick={() => handleTransition("start_review")}
                  >
                    <PlayCircle className="size-3.5" />
                    Start Verification Review
                  </Button>
                )}

                {detail.application_status === "under_review" && (
                  <>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={actionsDisabled}
                      onClick={() => handleTransition("approve")}
                    >
                      <BadgeCheck className="size-3.5" />
                      Approve &amp; Publish Business
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={actionsDisabled}
                      onClick={() => handleTransition("request_correction")}
                    >
                      <AlertTriangle className="size-3.5" />
                      Request Correction
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={actionsDisabled}
                      onClick={() => handleTransition("reject")}
                    >
                      <XCircle className="size-3.5" />
                      Reject Application
                    </Button>
                  </>
                )}

                {detail.application_status === "approved" && (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
                      <p className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                        <BadgeCheck className="size-4" />
                        Verified &amp; Approved
                      </p>
                      <p className="mt-1 text-emerald-800">
                        This business is permanently approved and published on OoruNodi.
                      </p>
                      {detail.approved_at && (
                        <p className="mt-1 text-[11px] text-emerald-700">
                          Approved on {new Date(detail.approved_at).toLocaleString()}
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      className="w-full"
                      disabled={actionsDisabled}
                      onClick={() => handleTransition("suspend")}
                    >
                      <PauseCircle className="size-3.5" />
                      Suspend Listing
                    </Button>
                  </div>
                )}

                {detail.application_status === "rejected" && (
                  <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                    This application was rejected and remains unpublished.
                  </p>
                )}

                {detail.application_status === "suspended" && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={actionsDisabled}
                    onClick={() => handleTransition("reinstate")}
                  >
                    <CheckCircle2 className="size-3.5" />
                    Reinstate Listing
                  </Button>
                )}

                {detail.application_status === "correction_required" && (
                  <p className="text-xs text-slate-500">
                    Waiting for business owner to update and resubmit this application.
                  </p>
                )}
              </div>
            </div>
          </DashboardPanel>

          <DashboardPanel title={`Verification History (${detail.verification_history.length})`}>
            {detail.verification_history.length === 0 ? (
              <p className="text-xs text-slate-500">No history events recorded yet.</p>
            ) : (
              <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                {detail.verification_history.map((h) => (
                  <div key={h.id} className="rounded-lg border border-slate-200 p-2.5 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                      <History className="size-3 text-[#126B45]" />
                      <span className="capitalize">
                        {(h.decision_action ?? "transition").replace(/_/g, " ")}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      {h.previous_app_status ?? h.previous_status} &rarr;{" "}
                      {h.new_app_status ?? h.new_status}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {h.reviewer_name ?? "Reviewer"} · {new Date(h.reviewed_at).toLocaleString()}
                    </p>
                    {h.rejection_reason && (
                      <p className="mt-1 text-[11px] text-slate-700">Reason: {h.rejection_reason}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </DashboardPanel>

          {detail.admin_notes.length > 0 && (
            <DashboardPanel title={`Internal Notes (${detail.admin_notes.length})`}>
              <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                {detail.admin_notes.map((n) => (
                  <div key={n.id} className="rounded-lg bg-slate-50 p-2.5 text-xs">
                    <p className="text-slate-800">{n.note}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {n.author_name ?? "Admin"} · {new Date(n.created_at).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </DashboardPanel>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AdminVerificationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <AdminGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Admin Console", href: "/admin" },
        { label: "Business Verification", href: "/admin/verifications" },
        { label: "Application Review" },
      ]}
    >
      {(ctx) => <AdminApplicationReviewContent {...ctx} businessId={id} />}
    </AdminGuardShell>
  );
}
