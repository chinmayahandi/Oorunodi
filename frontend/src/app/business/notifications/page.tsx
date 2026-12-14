"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Check, Loader2 } from "lucide-react";

import {
  BusinessGuardShell,
  type BusinessSessionContextValue,
} from "@/components/business/BusinessGuardShell";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fetchOwnerNotifications, markOwnerNotificationRead } from "@/services/business.service";
import type { OwnerNotificationRecord } from "@/types/api";

function BusinessNotificationsContent({
  accessToken,
  onUnreadChange,
}: BusinessSessionContextValue & { onUnreadChange: (count: number) => void }) {
  const [notifications, setNotifications] = useState<OwnerNotificationRecord[]>([]);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchOwnerNotifications(accessToken);
      setNotifications(res.data);
      onUnreadChange(res.data.filter((n) => !n.is_read).length);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, onUnreadChange]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id: string) => {
    await markOwnerNotificationRead(accessToken, id).catch(() => undefined);
    setNotifications((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, is_read: true } : n));
      onUnreadChange(next.filter((n) => !n.is_read).length);
      return next;
    });
  };

  const visible =
    filter === "unread" ? notifications.filter((n) => !n.is_read) : notifications;

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Notifications"
        description="Status updates for application submissions, correction requests, approvals, and suspensions."
        actions={
          <div className="flex gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={filter === "all" ? "primary" : "secondary"}
              onClick={() => setFilter("all")}
            >
              All ({notifications.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={filter === "unread" ? "primary" : "secondary"}
              onClick={() => setFilter("unread")}
            >
              Unread ({notifications.filter((n) => !n.is_read).length})
            </Button>
          </div>
        }
      />

      {errorMsg && <ErrorState title="Notice" message={errorMsg} />}

      <DashboardPanel contentClassName="p-0">
        {loading ? (
          <div className="flex items-center gap-2 p-6 text-xs text-slate-500">
            <Loader2 className="size-4 animate-spin text-[#126B45]" />
            Loading notifications...
          </div>
        ) : visible.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title={filter === "unread" ? "No unread notifications" : "No notifications yet"}
              description="Administrator verification alerts will appear here when your applications are reviewed."
            />
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visible.map((n) => {
              const bizId =
                typeof n.metadata?.business_id === "string" ? n.metadata.business_id : null;
              return (
                <li
                  key={n.id}
                  className={`flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-xs ${
                    n.is_read ? "bg-white" : "bg-[#126B45]/[0.03]"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Bell className="size-3.5 text-[#126B45]" />
                      <span className="text-sm font-semibold text-slate-900">{n.title}</span>
                      {!n.is_read && <Badge variant="forest">New</Badge>}
                    </div>
                    <p className="text-slate-600">{n.body}</p>
                    <p className="text-[11px] text-slate-400">
                      {new Date(n.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {bizId && (
                      <Button variant="secondary" size="sm" asChild>
                        <Link href={`/business/businesses/${bizId}`}>View Application</Link>
                      </Button>
                    )}
                    {!n.is_read && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => handleMarkRead(n.id)}
                      >
                        <Check className="size-3.5" />
                        Mark Read
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </DashboardPanel>
    </div>
  );
}

export default function BusinessNotificationsPage() {
  const [unreadCount, setUnreadCount] = useState(0);
  return (
    <BusinessGuardShell
      unreadCount={unreadCount}
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Business Portal", href: "/business" },
        { label: "Notifications" },
      ]}
    >
      {(ctx) => <BusinessNotificationsContent {...ctx} onUnreadChange={setUnreadCount} />}
    </BusinessGuardShell>
  );
}
