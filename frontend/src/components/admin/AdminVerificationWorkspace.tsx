"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  Eye,
  FileText,
  History,
  Loader2,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Search,
  XCircle,
} from "lucide-react";

import {
  BusinessStatusBadge,
  formatOwnershipType,
} from "@/components/business/BusinessStatusBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import {
  decideAdminCategory,
  decideAdminDocument,
  fetchAdminBusinessDetail,
  fetchAdminBusinesses,
  transitionAdminBusiness,
} from "@/services/admin.service";
import { fetchAllDistrictOptions, fetchCategoryFormSchemas } from "@/services/business.service";
import { requestSignedDocumentUrl } from "@/services/storage.service";
import type {
  AdminBusinessApplicationListItem,
  AdminBusinessDetail,
  CategoryFormConfig,
} from "@/types/api";
import type { PublicDistrictSummary } from "@/types/public";

const STATUS_FILTERS = [
  { value: "", label: "All Applications" },
  { value: "submitted", label: "Submitted" },
  { value: "under_review", label: "Under Review" },
  { value: "correction_required", label: "Correction Required" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "suspended", label: "Suspended" },
  { value: "draft", label: "Drafts" },
] as const;

export function AdminVerificationWorkspace({ accessToken }: { accessToken: string }) {
  const { toast } = useToast();

  const [items, setItems] = useState<AdminBusinessApplicationListItem[]>([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [statusFilter, setStatusFilter] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");

  const [districts, setDistricts] = useState<PublicDistrictSummary[]>([]);
  const [categories, setCategories] = useState<CategoryFormConfig[]>([]);

  const [selectedDetail, setSelectedDetail] = useState<AdminBusinessDetail | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [acting, setActing] = useState(false);
  const [previewingAssetId, setPreviewingAssetId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [decisionReason, setDecisionReason] = useState("");
  const [internalNote, setInternalNote] = useState("");

  useEffect(() => {
    Promise.all([fetchAllDistrictOptions(), fetchCategoryFormSchemas()])
      .then(([dList, cRes]) => {
        setDistricts(dList);
        setCategories(cRes.data);
      })
      .catch(() => undefined);
  }, []);

  const loadList = useCallback(async () => {
    setLoadingList(true);
    setErrorMsg(null);
    try {
      const res = await fetchAdminBusinesses(accessToken, {
        status: statusFilter || undefined,
        q: searchTerm.trim() || undefined,
        district_id: districtFilter || undefined,
        category_slug: categoryFilter || undefined,
        page,
        page_size: 10,
      });
      setItems(res.data.items);
      setStatusCounts(res.data.status_counts);
      setTotalPages(Math.max(1, res.data.total_pages));
      setTotalCount(res.data.total);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load business applications.");
    } finally {
      setLoadingList(false);
    }
  }, [accessToken, statusFilter, searchTerm, districtFilter, categoryFilter, page]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const openDetail = async (businessId: string) => {
    setLoadingDetail(true);
    setErrorMsg(null);
    try {
      const res = await fetchAdminBusinessDetail(accessToken, businessId);
      setSelectedDetail(res.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not inspect business application.");
    } finally {
      setLoadingDetail(false);
    }
  };

  const handlePreviewPrivateDoc = async (assetId: string | null | undefined) => {
    if (!assetId) return;
    setPreviewingAssetId(assetId);
    try {
      const res = await requestSignedDocumentUrl(accessToken, assetId);
      window.open(res.data.access_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not issue signed preview link.");
    } finally {
      setPreviewingAssetId(null);
    }
  };

  const handleDocDecision = async (docId: string, decision: "approved" | "rejected") => {
    if (!selectedDetail) return;
    if (decision === "rejected" && !decisionReason.trim()) {
      setErrorMsg("Enter a rejection reason in the decision box before rejecting a document.");
      return;
    }
    setActing(true);
    setErrorMsg(null);
    try {
      const res = await decideAdminDocument(accessToken, selectedDetail.id, docId, {
        decision,
        rejection_reason: decision === "rejected" ? decisionReason.trim() : undefined,
        internal_note: internalNote.trim() || undefined,
      });
      setSelectedDetail(res.data);
      toast({
        title: `Document ${decision}`,
        description: "Document verification status updated.",
        variant: "success",
      });
      await loadList();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Document decision failed.");
    } finally {
      setActing(false);
    }
  };

  const handleCategoryDecision = async (
    categoryId: string,
    decision: "approved" | "correction_required" | "rejected" | "suspended"
  ) => {
    if (!selectedDetail) return;
    if (decision !== "approved" && !decisionReason.trim()) {
      setErrorMsg("Enter a reason before requesting correction, rejecting, or suspending a category.");
      return;
    }
    setActing(true);
    setErrorMsg(null);
    try {
      const res = await decideAdminCategory(accessToken, selectedDetail.id, categoryId, {
        decision,
        reason: decisionReason.trim() || undefined,
        internal_note: internalNote.trim() || undefined,
      });
      setSelectedDetail(res.data);
      toast({
        title: "Category decision saved",
        description: `Category status set to ${decision.replace("_", " ")}.`,
        variant: "success",
      });
      await loadList();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Category decision failed.");
    } finally {
      setActing(false);
    }
  };

  const handleApplicationTransition = async (
    action: "start_review" | "request_correction" | "approve" | "reject" | "suspend" | "reinstate"
  ) => {
    if (!selectedDetail) return;
    if (
      (action === "request_correction" || action === "reject" || action === "suspend") &&
      !decisionReason.trim()
    ) {
      setErrorMsg("A reason is mandatory for correction requests, rejections, and suspensions.");
      return;
    }
    setActing(true);
    setErrorMsg(null);
    try {
      const res = await transitionAdminBusiness(accessToken, selectedDetail.id, {
        action,
        reason: decisionReason.trim() || undefined,
        internal_note: internalNote.trim() || undefined,
      });
      setSelectedDetail(res.data);
      setDecisionReason("");
      setInternalNote("");
      toast({
        title: "Verification status updated",
        description: `Business moved to ${res.data.application_status.replace("_", " ")}.`,
        variant: "success",
      });
      await loadList();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not complete workflow transition.");
    } finally {
      setActing(false);
    }
  };

  return (
    <section id="verification" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">
            Business Verification Queue
          </h2>
          <p className="text-sm text-secondary-ink">
            Review Karnataka tourism applications, inspect private verification documents, and manage category approvals.
          </p>
        </div>
        <Button type="button" variant="secondary" size="sm" onClick={loadList} disabled={loadingList}>
          <RefreshCw className={`size-3.5 ${loadingList ? "animate-spin" : ""}`} />
          Refresh Queue ({totalCount})
        </Button>
      </div>

      {/* Status Counts & Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((f) => {
          const count =
            f.value === ""
              ? Object.values(statusCounts).reduce((a, b) => a + b, 0)
              : statusCounts[f.value] ?? 0;
          const active = statusFilter === f.value;
          return (
            <button
              key={f.value || "all"}
              type="button"
              onClick={() => {
                setStatusFilter(f.value);
                setPage(1);
              }}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? "border-forest bg-forest text-white"
                  : "border-border bg-white text-ink hover:bg-secondary"
              }`}
            >
              {f.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Search & Dropdown Filters */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute top-3 left-3 size-4 text-secondary-ink" />
            <Input
              className="pl-9"
              placeholder="Search business name, ON-KA reference, owner, locality..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            value={districtFilter}
            onChange={(e) => {
              setDistrictFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by district"
            className="flex h-10 w-full rounded-xl border border-border bg-white px-3 text-sm text-ink"
          >
            <option value="">All Districts</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by category"
            className="flex h-10 w-full rounded-xl border border-border bg-white px-3 text-sm text-ink"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {errorMsg && <ErrorState title="Verification Action Notice" message={errorMsg} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Application List */}
        <div className="space-y-3 lg:col-span-5">
          {loadingList ? (
            <Card>
              <CardContent className="flex items-center gap-2 p-6 text-sm text-secondary-ink">
                <Loader2 className="size-4 animate-spin text-forest" />
                Loading applications...
              </CardContent>
            </Card>
          ) : items.length === 0 ? (
            <EmptyState
              title="No matching applications"
              description="No business applications match the selected status, district, or search filter."
            />
          ) : (
            items.map((item) => {
              const selected = selectedDetail?.id === item.id;
              return (
                <Card
                  key={item.id}
                  className={`cursor-pointer transition-all ${
                    selected ? "border-forest ring-2 ring-forest/20" : "hover:border-forest/50"
                  }`}
                  onClick={() => openDetail(item.id)}
                >
                  <CardContent className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-ink">{item.business_name}</p>
                        <p className="text-xs text-secondary-ink">
                          {item.registration_ref} · v{item.current_version}
                        </p>
                      </div>
                      <BusinessStatusBadge status={item.application_status} />
                    </div>
                    <p className="text-xs text-secondary-ink">
                      Owner: {item.owner_name ?? "Unknown"} ({item.owner_email ?? "n/a"})
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-secondary-ink">
                      <span>{[item.locality, item.district_name].filter(Boolean).join(", ") || "Karnataka"}</span>
                      <span>
                        Docs: {item.document_count} ({item.pending_document_count} pending)
                      </span>
                    </div>
                    {item.category_names.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {item.category_names.map((cn) => (
                          <Badge key={cn} variant="neutral" className="text-[10px]">
                            {cn}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-secondary-ink">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span>
                Page {page} of {totalPages}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          )}
        </div>

        {/* Inspection & Decision Panel */}
        <div className="lg:col-span-7">
          {loadingDetail ? (
            <Card>
              <CardContent className="flex items-center gap-2 p-8 text-sm text-secondary-ink">
                <Loader2 className="size-4 animate-spin text-forest" />
                Loading application inspection details...
              </CardContent>
            </Card>
          ) : !selectedDetail ? (
            <EmptyState
              title="Select an application to inspect"
              description="Choose any business application on the left to review details, preview private documents, approve categories, and record decisions."
            />
          ) : (
            <Card className="bg-white ooru-card-shadow">
              <CardHeader className="border-b border-border/70 bg-cream/50">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-lg">{selectedDetail.business_name}</CardTitle>
                      <Badge variant="coastal">{selectedDetail.registration_ref}</Badge>
                      <BusinessStatusBadge status={selectedDetail.application_status} />
                    </div>
                    <CardDescription className="mt-1">
                      Owner: {selectedDetail.owner_name} ({selectedDetail.owner_email}) ·{" "}
                      {formatOwnershipType(selectedDetail.ownership_type)}
                    </CardDescription>
                  </div>
                  <Badge variant="neutral">
                    Publication: {selectedDetail.publication_status}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-6 p-6">
                {/* Summary & Address */}
                <div className="grid grid-cols-1 gap-4 rounded-2xl border border-border bg-cream/35 p-4 text-xs sm:grid-cols-2">
                  <div className="space-y-1">
                    <p className="font-bold text-ink uppercase">Contact &amp; Identity</p>
                    <p>Email: {selectedDetail.contact_email ?? "Not set"}</p>
                    <p>Phone: {selectedDetail.contact_phone ?? "Not set"}</p>
                    {selectedDetail.website_url && <p>Website: {selectedDetail.website_url}</p>}
                  </div>
                  <div className="space-y-1">
                    <p className="font-bold text-ink uppercase">Karnataka Location</p>
                    <p>{selectedDetail.location.address_line_1 || "Address pending"}</p>
                    <p>
                      {[
                        selectedDetail.location.locality,
                        selectedDetail.location.taluk_name,
                        selectedDetail.location.district_name,
                        selectedDetail.location.postal_code,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </div>
                  {selectedDetail.description && (
                    <div className="sm:col-span-2">
                      <p className="font-bold text-ink uppercase">Description</p>
                      <p className="mt-1 leading-relaxed text-secondary-ink">
                        {selectedDetail.description}
                      </p>
                    </div>
                  )}
                </div>

                {/* Public Images */}
                {selectedDetail.images.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-ink uppercase">
                      Business Media ({selectedDetail.images.length})
                    </h4>
                    <div className="flex flex-wrap gap-3">
                      {selectedDetail.images.map((img) => (
                        <a
                          key={img.id}
                          href={img.secure_url}
                          target="_blank"
                          rel="noreferrer"
                          className="group relative overflow-hidden rounded-xl border border-border"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={img.secure_url}
                            alt={img.alt_text ?? img.image_role}
                            className="size-20 object-cover"
                          />
                          <span className="block bg-white/95 px-2 py-0.5 text-center text-[10px] font-semibold text-ink uppercase">
                            {img.image_role}
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Categories & Independent Verification */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-ink uppercase">
                    Categories &amp; Category-Specific Verification ({selectedDetail.categories.length})
                  </h4>
                  {selectedDetail.categories.map((cat) => (
                    <div key={cat.category_id} className="space-y-2 rounded-2xl border border-border p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-ink">{cat.category_name}</span>
                          {cat.is_primary && <Badge variant="gold">Primary</Badge>}
                          <BusinessStatusBadge status={cat.verification_status} />
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            disabled={acting}
                            onClick={() => handleCategoryDecision(cat.category_id, "approved")}
                          >
                            Approve Category
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={acting}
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
                            disabled={acting}
                            onClick={() => handleCategoryDecision(cat.category_id, "rejected")}
                          >
                            Reject
                          </Button>
                        </div>
                      </div>
                      <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                        {Object.entries(cat.details).map(([k, v]) => (
                          <div key={k} className="rounded-lg bg-muted/40 px-2.5 py-1.5">
                            <dt className="font-semibold text-secondary-ink capitalize">
                              {k.replace(/_/g, " ")}
                            </dt>
                            <dd className="text-ink">
                              {Array.isArray(v) ? v.join(", ") : String(v)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ))}
                </div>

                {/* Private Verification Documents */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-ink uppercase">
                    Private Verification Documents ({selectedDetail.documents.length})
                  </h4>
                  {selectedDetail.documents.length === 0 ? (
                    <p className="text-xs text-secondary-ink">No documents uploaded yet.</p>
                  ) : (
                    selectedDetail.documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex flex-col justify-between gap-3 rounded-2xl border border-border p-3.5 sm:flex-row sm:items-center"
                      >
                        <div className="space-y-0.5 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <FileText className="size-4 text-forest" />
                            <span className="font-bold text-ink">
                              {doc.document_label || doc.document_type}
                            </span>
                            <Badge variant="neutral">v{doc.version_number}</Badge>
                            <BusinessStatusBadge status={doc.verification_status} />
                          </div>
                          <p className="text-secondary-ink">
                            File: {doc.filename} ({doc.mime_type ?? doc.resource_type})
                          </p>
                          {doc.rejection_reason && (
                            <p className="text-cultural-red">Rejection: {doc.rejection_reason}</p>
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
                              Secure Preview
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            disabled={acting}
                            onClick={() => handleDocDecision(doc.id, "approved")}
                          >
                            Approve
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={acting}
                            onClick={() => handleDocDecision(doc.id, "rejected")}
                          >
                            Reject
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Decision Reason, Internal Notes & Application Actions */}
                <div className="space-y-4 rounded-2xl border border-border bg-cream/55 p-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="admin-reason">
                        Owner-Visible Reason (Required for correction / reject / suspend)
                      </Label>
                      <Textarea
                        id="admin-reason"
                        rows={2}
                        placeholder="Clear actionable reason shared with the business owner..."
                        value={decisionReason}
                        onChange={(e) => setDecisionReason(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="admin-internal-note">
                        Internal Admin Note (Never exposed publicly or to owner)
                      </Label>
                      <Textarea
                        id="admin-internal-note"
                        rows={2}
                        placeholder="Confidential verification audit note..."
                        value={internalNote}
                        onChange={(e) => setInternalNote(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {selectedDetail.application_status === "submitted" && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={acting}
                        onClick={() => handleApplicationTransition("start_review")}
                      >
                        <PlayCircle className="size-3.5" />
                        Start Verification Review
                      </Button>
                    )}

                    {selectedDetail.application_status === "under_review" && (
                      <>
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={acting}
                          onClick={() => handleApplicationTransition("approve")}
                        >
                          <BadgeCheck className="size-3.5" />
                          Approve &amp; Publish Business
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={acting}
                          onClick={() => handleApplicationTransition("request_correction")}
                        >
                          <AlertTriangle className="size-3.5" />
                          Request Correction
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          disabled={acting}
                          onClick={() => handleApplicationTransition("reject")}
                        >
                          <XCircle className="size-3.5" />
                          Reject Application
                        </Button>
                      </>
                    )}

                    {selectedDetail.application_status === "approved" && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={acting}
                        onClick={() => handleApplicationTransition("suspend")}
                      >
                        <PauseCircle className="size-3.5" />
                        Suspend Business Listing
                      </Button>
                    )}

                    {selectedDetail.application_status === "suspended" && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={acting}
                        onClick={() => handleApplicationTransition("reinstate")}
                      >
                        <CheckCircle2 className="size-3.5" />
                        Reinstate Business
                      </Button>
                    )}
                  </div>
                </div>

                {/* Verification History & Internal Notes */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <h4 className="inline-flex items-center gap-1.5 text-xs font-bold text-ink uppercase">
                      <History className="size-3.5 text-forest" />
                      Verification History ({selectedDetail.verification_history.length})
                    </h4>
                    <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                      {selectedDetail.verification_history.map((h) => (
                        <div key={h.id} className="rounded-xl border border-border p-2.5 text-xs">
                          <p className="font-bold text-ink">
                            {(h.decision_action ?? "transition").replace(/_/g, " ")}:{" "}
                            {h.previous_app_status ?? h.previous_status} &rarr;{" "}
                            {h.new_app_status ?? h.new_status}
                          </p>
                          <p className="text-secondary-ink">
                            By {h.reviewer_name ?? h.reviewed_by} ·{" "}
                            {new Date(h.reviewed_at).toLocaleString()}
                          </p>
                          {h.rejection_reason && (
                            <p className="mt-1 text-ink">Reason: {h.rejection_reason}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-ink uppercase">
                      Internal Admin Notes ({selectedDetail.admin_notes.length})
                    </h4>
                    <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                      {selectedDetail.admin_notes.length === 0 ? (
                        <p className="text-xs text-secondary-ink">No internal notes recorded.</p>
                      ) : (
                        selectedDetail.admin_notes.map((n) => (
                          <div
                            key={n.id}
                            className="rounded-xl border border-border bg-muted/30 p-2.5 text-xs"
                          >
                            <p className="text-ink">{n.note}</p>
                            <p className="mt-1 text-secondary-ink">
                              {n.author_name ?? "Admin"} · {new Date(n.created_at).toLocaleString()}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </section>
  );
}
