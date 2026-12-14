"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, Check, CheckCheck, Loader2 } from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import {
  TouristGuardShell,
  type TouristSessionContextValue,
} from "@/components/tourist/TouristGuardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  fetchTouristNotifications,
  markAllTouristNotificationsRead,
  markTouristNotificationRead,
} from "@/services/dashboard.service";
import type { OwnerNotificationRecord } from "@/types/api";

function TouristNotificationsContent({
  accessToken,
  onUnreadChange,
}: TouristSessionContextValue & { onUnreadChange: (count: number) => void }) {
  const [items, setItems] = useState<OwnerNotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchTouristNotifications(accessToken);
      setItems(res.data);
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
    await markTouristNotificationRead(accessToken, id).catch(() => undefined);
    setItems((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, is_read: true } : n));
      onUnreadChange(next.filter((n) => !n.is_read).length);
      return next;
    });
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      await markAllTouristNotificationsRead(accessToken);
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      onUnreadChange(0);
    } finally {
      setMarkingAll(false);
    }
  };

  const unread = items.filter((n) => !n.is_read).length;

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Notifications"
        description="Account activity, security alerts, and updates for your traveler profile."
        meta={
          <Badge variant={unread > 0 ? "forest" : "neutral"}>
            <Bell className="size-3" />
            {unread} unread
          </Badge>
        }
        actions={
          unread > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={markingAll}
              onClick={handleMarkAllRead}
            >
              {markingAll ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <CheckCheck className="size-3.5" />
              )}
              Mark All Read
            </Button>
          )
        }
      />

      {errorMsg && <ErrorState title="Notifications Error" message={errorMsg} />}

      <DashboardPanel
        title="Recent Updates"
        description="Genuine platform notifications linked to your account"
        contentClassName="p-0"
      >
        {loading ? (
          <div className="flex items-center gap-2 p-6 text-xs text-slate-500">
            <Loader2 className="size-4 animate-spin text-[#126B45]" />
            Loading notifications...
          </div>
        ) : items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No notifications yet"
              description="Important account and security updates will appear here."
              icon={<Bell className="size-6" />}
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((n) => (
              <div
                key={n.id}
                className={`flex items-start justify-between gap-3 px-4 py-3.5 text-xs ${
                  n.is_read ? "bg-white" : "bg-[#EEF5F1]/60"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {!n.is_read && <span className="size-2 rounded-full bg-[#126B45]" />}
                    <p className="font-semibold text-slate-900">{n.title}</p>
                    <span className="text-[11px] text-slate-400">
                      {new Date(n.created_at).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </span>
                  </div>
                  <p className="leading-relaxed text-slate-600">{n.body}</p>
                </div>
                {!n.is_read && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-7 shrink-0 px-2.5 text-[11px]"
                    onClick={() => void handleMarkRead(n.id)}
                  >
                    <Check className="size-3" />
                    Mark read
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </DashboardPanel>
    </div>
  );
}

export default function TouristNotificationsPage() {
  const [unreadCount, setUnreadCount] = useState(0);

  return (
    <TouristGuardShell
      unreadCount={unreadCount}
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Tourist Account", href: "/tourist" },
        { label: "Notifications" },
      ]}
    >
      {(ctx) => <TouristNotificationsContent {...ctx} onUnreadChange={setUnreadCount} />}
    </TouristGuardShell>
  );
}
