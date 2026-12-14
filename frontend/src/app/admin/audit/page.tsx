"use client";

import { useCallback, useEffect, useState } from "react";
import { History, Loader2, Search, ShieldCheck } from "lucide-react";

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
import { fetchAdminAuditLogs } from "@/services/dashboard.service";
import type { AdminActivityItem } from "@/types/api";

function AdminAuditLogsContent({ accessToken, adminSummary }: AdminSessionContextValue) {
  const [items, setItems] = useState<AdminActivityItem[]>([]);
  const [eventTypes, setEventTypes] = useState<string[]>([]);
  const [resourceTypes, setResourceTypes] = useState<string[]>([]);
  const [eventType, setEventType] = useState("all");
  const [resourceType, setResourceType] = useState("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchAdminAuditLogs(accessToken, {
        event_type: eventType,
        resource_type: resourceType,
        q: q.trim() || undefined,
        page,
        page_size: 20,
      });
      setItems(res.data.items);
      setTotal(res.data.total);
      setTotalPages(Math.max(1, res.data.total_pages));
      setEventTypes(res.data.available_event_types);
      setResourceTypes(res.data.available_resource_types);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load audit trail.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, eventType, resourceType, q, page]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Audit Logs & Security"
        description="Immutable security, moderation, verification, and catalog trail protected by MFA verification."
        meta={
          <Badge variant="forest">
            <ShieldCheck className="size-3" />
            Session {adminSummary.aal.toUpperCase()} · {total} event{total === 1 ? "" : "s"}
          </Badge>
        }
      />

      {errorMsg && <ErrorState title="Audit Log Error" message={errorMsg} />}

      <DashboardPanel contentClassName="p-3.5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
            <Input
              className="h-9 pl-9 text-xs"
              placeholder="Search actor, event, resource, or record ID..."
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            value={eventType}
            onChange={(e) => {
              setEventType(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by event type"
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 md:col-span-4"
          >
            <option value="all">All Event Types</option>
            {eventTypes.map((ev) => (
              <option key={ev} value={ev}>
                {ev}
              </option>
            ))}
          </select>
          <select
            value={resourceType}
            onChange={(e) => {
              setResourceType(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by resource type"
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 md:col-span-3"
          >
            <option value="all">All Resources</option>
            {resourceTypes.map((rt) => (
              <option key={rt} value={rt}>
                {rt}
              </option>
            ))}
          </select>
        </div>
      </DashboardPanel>

      <DashboardPanel
        title="Platform Activity History"
        description="Read-only trail recording actor, action, target record, and Asia/Kolkata timestamp"
        contentClassName="p-0"
      >
        {loading ? (
          <div className="flex items-center gap-2 p-6 text-xs text-slate-500">
            <Loader2 className="size-4 animate-spin text-[#126B45]" />
            Loading audit events...
          </div>
        ) : items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No audit logs found"
              description="Adjust your filters to view recorded security and administrative actions."
              icon={<History className="size-6" />}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Timestamp (IST)</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Action / Event</th>
                  <th className="px-4 py-2.5">Affected Record</th>
                  <th className="px-4 py-2.5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                      {new Date(item.created_at).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">
                        {item.actor_name ?? item.actor_email ?? "System"}
                      </p>
                      <p className="text-[11px] text-slate-500">{item.actor_role ?? "system"}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="neutral" className="font-mono text-[10px]">
                        {item.event_type}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-800">{item.resource_type}</span>
                      {item.resource_id && (
                        <p className="font-mono text-[10px] text-slate-500">{item.resource_id}</p>
                      )}
                    </td>
                    <td className="max-w-xs px-4 py-3 text-[11px] text-slate-500">
                      {Object.keys(item.metadata).length > 0
                        ? Object.entries(item.metadata)
                            .slice(0, 3)
                            .map(([k, v]) => `${k}: ${String(v)}`)
                            .join(" · ")
                        : "—"}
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
    </div>
  );
}

export default function AdminAuditLogsPage() {
  return (
    <AdminGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Admin Console", href: "/admin" },
        { label: "Audit Logs & Security" },
      ]}
    >
      {(ctx) => <AdminAuditLogsContent {...ctx} />}
    </AdminGuardShell>
  );
}
