"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Eye, FileText, Loader2, Pencil, Plus, Store } from "lucide-react";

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
import { fetchBusinessOnboardingStatus } from "@/services/auth.service";
import type { BusinessOnboardingStatus } from "@/types/api";

function MyBusinessesContent({
  accessToken,
  onUnreadChange,
}: BusinessSessionContextValue & { onUnreadChange: (count: number) => void }) {
  const [data, setData] = useState<BusinessOnboardingStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchBusinessOnboardingStatus(accessToken);
      setData(res.data);
      onUnreadChange(res.data.unread_notifications ?? 0);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load your businesses.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, onUnreadChange]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const businesses = data?.businesses ?? [];

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="My Businesses"
        description="View application status, edit drafts, manage verification documents, and submit corrections."
        actions={
          <Button variant="primary" size="sm" asChild>
            <Link href="/business/register">
              <Plus className="size-3.5" />
              Register Business
            </Link>
          </Button>
        }
      />

      {errorMsg && <ErrorState title="Could not load businesses" message={errorMsg} />}

      <DashboardPanel contentClassName="p-0">
        {loading ? (
          <div className="flex items-center gap-2 p-6 text-xs text-slate-500">
            <Loader2 className="size-4 animate-spin text-[#126B45]" />
            Loading your registered businesses...
          </div>
        ) : businesses.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No businesses registered yet"
              description="Create your first Karnataka tourism business application to start verification."
              action={
                <Button variant="primary" size="sm" asChild>
                  <Link href="/business/register">
                    <Store className="size-3.5" />
                    Register Your First Business
                  </Link>
                </Button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Business Name</th>
                  <th className="px-4 py-3">Categories</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Visibility</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {businesses.map((biz) => {
                  const canEdit =
                    biz.application_status === "draft" ||
                    biz.application_status === "correction_required";
                  return (
                    <tr key={biz.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-[11px] font-medium text-slate-700 whitespace-nowrap">
                        {biz.registration_ref}
                        <span className="ml-1.5 text-slate-400">v{biz.current_version ?? 1}</span>
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/business/businesses/${biz.id}`}
                          className="font-semibold text-slate-900 hover:text-[#126B45]"
                        >
                          {biz.business_name}
                        </Link>
                        {biz.last_decision_reason && (
                          <p className="mt-0.5 max-w-xs truncate text-[11px] text-orange-700">
                            Note: {biz.last_decision_reason}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {(biz.categories ?? []).map((cat) => (
                            <Badge key={cat.category_id} variant="neutral" className="text-[10px]">
                              {cat.category_name}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {[biz.locality, biz.district_name].filter(Boolean).join(", ") || "Pending"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <BusinessStatusBadge status={biz.application_status} />
                      </td>
                      <td className="px-4 py-3 capitalize text-slate-600 whitespace-nowrap">
                        {biz.publication_status}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button variant="secondary" size="sm" asChild>
                            <Link href={`/business/businesses/${biz.id}`}>
                              <Eye className="size-3.5" />
                              View
                            </Link>
                          </Button>
                          <Button variant="ghost" size="sm" asChild>
                            <Link href={`/business/businesses/${biz.id}#documents`}>
                              <FileText className="size-3.5" />
                              Docs
                            </Link>
                          </Button>
                          {canEdit && (
                            <Button variant="primary" size="sm" asChild>
                              <Link href={`/business/businesses/${biz.id}/edit`}>
                                <Pencil className="size-3.5" />
                                {biz.application_status === "correction_required"
                                  ? "Fix & Resubmit"
                                  : "Edit Draft"}
                              </Link>
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </DashboardPanel>
    </div>
  );
}

export default function MyBusinessesPage() {
  const [unreadCount, setUnreadCount] = useState(0);
  return (
    <BusinessGuardShell
      unreadCount={unreadCount}
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Business Portal", href: "/business" },
        { label: "My Businesses" },
      ]}
    >
      {(ctx) => <MyBusinessesContent {...ctx} onUnreadChange={setUnreadCount} />}
    </BusinessGuardShell>
  );
}
