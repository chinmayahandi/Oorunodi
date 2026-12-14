"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Plus,
  XCircle,
} from "lucide-react";

import {
  BusinessGuardShell,
  type BusinessSessionContextValue,
} from "@/components/business/BusinessGuardShell";
import { BusinessStatusBadge } from "@/components/business/BusinessStatusBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fetchMyBusinesses, fetchOwnedBusinessDetail } from "@/services/business.service";
import type { BusinessOwnerDetail, BusinessSummary } from "@/types/api";

function BusinessVerificationContent({ accessToken }: BusinessSessionContextValue) {
  const [businesses, setBusinesses] = useState<BusinessSummary[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState<BusinessOwnerDetail | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setLoadingList(true);
    setErrorMsg(null);
    try {
      const res = await fetchMyBusinesses(accessToken);
      setBusinesses(res.data);
      if (res.data.length > 0 && !selectedId) {
        setSelectedId(res.data[0]!.id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load businesses.");
    } finally {
      setLoadingList(false);
    }
  }, [accessToken, selectedId]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let active = true;
    setLoadingDetail(true);
    fetchOwnedBusinessDetail(accessToken, selectedId)
      .then((res) => {
        if (active) setDetail(res.data);
      })
      .catch((err) => {
        if (active) setErrorMsg(err instanceof Error ? err.message : "Could not load verification detail.");
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [accessToken, selectedId]);

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Verification Status"
        description="Track business application references, document verification decisions, approved categories, and correction requests."
        actions={
          <Button variant="primary" size="sm" asChild>
            <Link href="/business/register">
              <Plus className="size-3.5" />
              Register Business
            </Link>
          </Button>
        }
      />

      {errorMsg && <ErrorState title="Verification Error" message={errorMsg} />}

      {loadingList ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
          <Loader2 className="size-4 animate-spin text-[#126B45]" />
          Loading application verification records...
        </div>
      ) : businesses.length === 0 ? (
        <EmptyState
          title="No applications submitted yet"
          description="Start a new Karnataka tourism business application to track verification progress here."
          actionLabel="Register Business"
          onAction={() => {
            window.location.href = "/business/register";
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Selector Column */}
          <DashboardPanel
            title={`Applications (${businesses.length})`}
            description="Select an application to inspect status & documents"
            className="lg:col-span-4"
            contentClassName="p-2"
          >
            <div className="space-y-1">
              {businesses.map((b) => {
                const active = b.id === selectedId;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedId(b.id)}
                    className={`flex w-full items-start justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                      active
                        ? "border-[#126B45] bg-[#EEF5F1]"
                        : "border-transparent hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{b.business_name}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        {b.registration_ref}
                      </p>
                    </div>
                    <BusinessStatusBadge status={b.application_status} />
                  </button>
                );
              })}
            </div>
          </DashboardPanel>

          {/* Detail Column */}
          <div className="space-y-5 lg:col-span-8">
            {loadingDetail || !detail ? (
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
                <Loader2 className="size-4 animate-spin text-[#126B45]" />
                Loading verification timeline...
              </div>
            ) : (
              <>
                <DashboardPanel
                  title={detail.business_name}
                  description={`Reference: ${detail.registration_ref} · Version ${detail.current_version}`}
                  actions={
                    <div className="flex items-center gap-2">
                      <BusinessStatusBadge status={detail.application_status} />
                      {(detail.application_status === "draft" ||
                        detail.application_status === "correction_required") && (
                        <Button size="sm" variant="primary" asChild>
                          <Link href={`/business/businesses/${detail.id}/edit`}>
                            {detail.application_status === "draft"
                              ? "Continue Draft"
                              : "Fix & Resubmit"}
                            <ArrowRight className="size-3.5" />
                          </Link>
                        </Button>
                      )}
                      {detail.application_status === "approved" && (
                        <Button size="sm" variant="secondary" asChild>
                          <Link href="/business/services/new">
                            Add Service
                            <ArrowRight className="size-3.5" />
                          </Link>
                        </Button>
                      )}
                    </div>
                  }
                >
                  {detail.application_status === "correction_required" && detail.last_decision_reason && (
                    <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-[#F5B700]/45 bg-[#FFF9EF] p-3 text-xs text-[#7A5600]">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                      <div>
                        <p className="font-semibold">Correction Instructions from Reviewer</p>
                        <p className="mt-0.5 leading-relaxed">{detail.last_decision_reason}</p>
                      </div>
                    </div>
                  )}

                  {detail.application_status === "rejected" && detail.last_decision_reason && (
                    <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                      <XCircle className="mt-0.5 size-4 shrink-0" />
                      <div>
                        <p className="font-semibold">Rejection Reason</p>
                        <p className="mt-0.5 leading-relaxed">{detail.last_decision_reason}</p>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                    <div>
                      <p className="text-[11px] text-slate-500">Submitted At</p>
                      <p className="font-medium text-slate-800">
                        {detail.submitted_at
                          ? new Date(detail.submitted_at).toLocaleDateString("en-IN")
                          : "Not submitted"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Approved At</p>
                      <p className="font-medium text-slate-800">
                        {detail.approved_at
                          ? new Date(detail.approved_at).toLocaleDateString("en-IN")
                          : "Pending"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">District</p>
                      <p className="font-medium text-slate-800">
                        {detail.location?.district_name ?? detail.location?.locality ?? "Karnataka"}
                      </p>
                    </div>
                  </div>
                </DashboardPanel>

                {/* Approved / Pending Categories */}
                <DashboardPanel
                  title={`Applied Categories (${detail.categories.length})`}
                  description="Only approved categories are eligible to publish public services"
                >
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {detail.categories.map((cat) => (
                      <div
                        key={cat.category_id}
                        className="flex items-start justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">{cat.category_name}</p>
                          {cat.decision_reason && (
                            <p className="mt-0.5 text-[11px] text-red-700">{cat.decision_reason}</p>
                          )}
                        </div>
                        <BusinessStatusBadge status={cat.verification_status} />
                      </div>
                    ))}
                  </div>
                </DashboardPanel>

                {/* Document Decisions */}
                <DashboardPanel
                  title={`Verification Documents (${detail.documents.length})`}
                  description="Private verification document review decisions"
                >
                  {detail.documents.length === 0 ? (
                    <p className="text-xs text-slate-500">No verification documents uploaded yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {detail.documents.map((doc) => (
                        <div key={doc.id} className="flex items-start justify-between gap-3 py-2.5 text-xs">
                          <div className="flex items-start gap-2">
                            <FileText className="mt-0.5 size-4 shrink-0 text-[#126B45]" />
                            <div>
                              <p className="font-semibold text-slate-900">
                                {doc.document_label || doc.document_type.replace(/_/g, " ")} (v
                                {doc.version_number})
                              </p>
                              {doc.rejection_reason && (
                                <p className="mt-0.5 text-[11px] text-red-700">
                                  Note: {doc.rejection_reason}
                                </p>
                              )}
                            </div>
                          </div>
                          <Badge
                            variant={
                              doc.verification_status === "approved"
                                ? "forest"
                                : doc.verification_status === "rejected"
                                  ? "sunset"
                                  : "gold"
                            }
                            className="capitalize"
                          >
                            {doc.verification_status}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </DashboardPanel>

                {/* Verification History */}
                <DashboardPanel
                  title="Verification History"
                  description="Chronological status changes recorded for this application"
                >
                  {detail.verification_history.length === 0 ? (
                    <p className="text-xs text-slate-500">No status transitions recorded yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {detail.verification_history.map((h) => {
                        const nextState = h.new_app_status ?? h.new_status;
                        return (
                          <div key={h.id} className="flex items-start gap-2.5 text-xs">
                            {nextState === "approved" ? (
                              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#126B45]" />
                            ) : nextState === "rejected" ? (
                              <XCircle className="mt-0.5 size-4 shrink-0 text-red-600" />
                            ) : (
                              <Clock className="mt-0.5 size-4 shrink-0 text-amber-600" />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-slate-900 capitalize">
                                  {nextState.replace(/_/g, " ")}
                                </span>
                                <span className="text-[11px] text-slate-400">
                                  {new Date(h.reviewed_at).toLocaleString("en-IN", {
                                    timeZone: "Asia/Kolkata",
                                    dateStyle: "medium",
                                    timeStyle: "short",
                                  })}
                                </span>
                              </div>
                              {(h.rejection_reason || h.review_notes) && (
                                <p className="mt-0.5 text-[11px] text-slate-600">
                                  {h.rejection_reason || h.review_notes}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </DashboardPanel>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function BusinessVerificationPage() {
  return (
    <BusinessGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Business Portal", href: "/business" },
        { label: "Verification Status" },
      ]}
    >
      {(ctx) => <BusinessVerificationContent {...ctx} />}
    </BusinessGuardShell>
  );
}
