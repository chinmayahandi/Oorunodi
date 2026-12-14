"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Search, ShieldAlert, ShieldCheck, UserCheck, Users } from "lucide-react";

import {
  AdminGuardShell,
  type AdminSessionContextValue,
} from "@/components/admin/AdminGuardShell";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { fetchAdminTourists, updateAdminTouristStatus } from "@/services/dashboard.service";
import type { AdminTouristListItem } from "@/types/api";

const STATUS_FILTERS = [
  { value: "all", label: "All Tourists" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: "pending_verification", label: "Pending Verification" },
];

function statusVariant(status: string): "forest" | "gold" | "sunset" | "neutral" {
  if (status === "active") return "forest";
  if (status === "suspended") return "sunset";
  if (status === "pending_verification") return "gold";
  return "neutral";
}

function AdminTouristsContent({ accessToken }: AdminSessionContextValue) {
  const { toast } = useToast();
  const [items, setItems] = useState<AdminTouristListItem[]>([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState("all");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selected, setSelected] = useState<AdminTouristListItem | null>(null);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadTourists = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchAdminTourists(accessToken, {
        q: q.trim() || undefined,
        status: statusFilter,
        page,
        page_size: 15,
      });
      setItems(res.data.items);
      setTotal(res.data.total);
      setTotalPages(Math.max(1, res.data.total_pages));
      setStatusCounts(res.data.status_counts ?? {});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load tourist directory.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, q, statusFilter, page]);

  useEffect(() => {
    void loadTourists();
  }, [loadTourists]);

  const handleStatusChange = async (target: AdminTouristListItem, nextStatus: "active" | "suspended") => {
    if (reason.trim().length < 3) {
      toast({
        title: "Reason required",
        description: "Please enter a brief moderation reason (at least 3 characters).",
        variant: "error",
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await updateAdminTouristStatus(accessToken, target.user_id, {
        account_status: nextStatus,
        reason: reason.trim(),
      });
      setItems((prev) => prev.map((t) => (t.user_id === target.user_id ? res.data : t)));
      setSelected(res.data);
      setReason("");
      toast({
        title: nextStatus === "suspended" ? "Tourist account restricted" : "Tourist account restored",
        description: `${target.full_name} is now ${nextStatus}. Action recorded in audit logs.`,
        variant: "success",
      });
      await loadTourists();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update tourist status.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Tourist Management"
        description="Search registered travelers, inspect permitted account details, and manage account restrictions with audit logging."
        meta={
          <Badge variant="neutral">
            <Users className="size-3" />
            {total} traveler{total === 1 ? "" : "s"}
          </Badge>
        }
      />

      {errorMsg && <ErrorState title="Tourist Directory Error" message={errorMsg} />}

      <DashboardPanel contentClassName="p-3.5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-6">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
            <Input
              className="h-9 pl-9 text-xs"
              placeholder="Search by traveler name, email, phone, or city..."
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 md:col-span-6">
            {STATUS_FILTERS.map((opt) => {
              const count = opt.value === "all" ? undefined : statusCounts[opt.value] ?? 0;
              const active = statusFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setStatusFilter(opt.value);
                    setPage(1);
                  }}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "border-[#126B45] bg-[#126B45] text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {opt.label}
                  {count !== undefined ? ` (${count})` : ""}
                </button>
              );
            })}
          </div>
        </div>
      </DashboardPanel>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <DashboardPanel
          title="Registered Tourists"
          description="Permitted profile fields only (authentication secrets are never exposed)"
          className={selected ? "lg:col-span-7" : "lg:col-span-12"}
          contentClassName="p-0"
        >
          {loading ? (
            <div className="flex items-center gap-2 p-6 text-xs text-slate-500">
              <Loader2 className="size-4 animate-spin text-[#126B45]" />
              Loading registered tourists...
            </div>
          ) : items.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No matching tourist accounts"
                description="Try clearing the search query or selecting another status filter."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Traveler</th>
                    <th className="px-4 py-2.5">City / State</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Registered</th>
                    <th className="px-4 py-2.5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((t) => (
                    <tr
                      key={t.user_id}
                      className={`hover:bg-slate-50/70 ${
                        selected?.user_id === t.user_id ? "bg-[#EEF5F1]/60" : ""
                      }`}
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{t.full_name}</p>
                        <p className="text-[11px] text-slate-500">{t.email}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {[t.home_city, t.home_state].filter(Boolean).join(", ") || "Not set"}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={statusVariant(t.account_status)} className="capitalize">
                          {t.account_status.replace("_", " ")}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {t.created_at
                          ? new Date(t.created_at).toLocaleDateString("en-IN", {
                              timeZone: "Asia/Kolkata",
                            })
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          className="h-7 px-2.5 text-xs"
                          onClick={() => {
                            setSelected(t);
                            setReason("");
                          }}
                        >
                          Inspect
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </DashboardPanel>

        {selected && (
          <DashboardPanel
            title="Tourist Account Review"
            description={selected.email}
            className="lg:col-span-5"
            actions={
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            }
          >
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-100 bg-slate-50 p-3">
                <div>
                  <p className="text-[11px] text-slate-500">Full Name</p>
                  <p className="font-semibold text-slate-900">{selected.full_name}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Account Status</p>
                  <Badge variant={statusVariant(selected.account_status)} className="mt-0.5 capitalize">
                    {selected.account_status.replace("_", " ")}
                  </Badge>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Phone</p>
                  <p className="font-medium text-slate-800">{selected.phone ?? "Not provided"}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Location</p>
                  <p className="font-medium text-slate-800">
                    {[selected.home_city, selected.home_state].filter(Boolean).join(", ") || "Not set"}
                  </p>
                </div>
              </div>

              {selected.travel_interests.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold text-slate-500 uppercase">
                    Travel Interests
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {selected.travel_interests.map((tag) => (
                      <Badge key={tag} variant="neutral">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <Label htmlFor="tourist-mod-reason">Moderation Reason *</Label>
                <Textarea
                  id="tourist-mod-reason"
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Document why this account is being restricted or restored..."
                />
                <div className="flex flex-wrap gap-2 pt-1">
                  {selected.account_status !== "suspended" ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={submitting}
                      onClick={() => handleStatusChange(selected, "suspended")}
                    >
                      {submitting ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <ShieldAlert className="size-3.5" />
                      )}
                      Restrict Account
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      disabled={submitting}
                      onClick={() => handleStatusChange(selected, "active")}
                    >
                      {submitting ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <UserCheck className="size-3.5" />
                      )}
                      Restore Account
                    </Button>
                  )}
                </div>
                <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  <ShieldCheck className="size-3.5 text-[#126B45]" />
                  All account moderation events are logged immutably with actor & timestamp.
                </p>
              </div>
            </div>
          </DashboardPanel>
        )}
      </div>
    </div>
  );
}

export default function AdminTouristsPage() {
  return (
    <AdminGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Admin Console", href: "/admin" },
        { label: "Tourist Management" },
      ]}
    >
      {(ctx) => <AdminTouristsContent {...ctx} />}
    </AdminGuardShell>
  );
}
