"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  BadgeCheck,
  Bookmark,
  CalendarCheck,
  ClipboardList,
  Flag,
  Globe,
  IndianRupee,
  Layers,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  ShieldCheck,
  Store,
  User,
  X,
} from "lucide-react";

import { OoruNodiBrand } from "@/components/branding/OoruNodiBrand";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { DASHBOARD_NAVIGATION } from "@/config/site";
import { useAuth } from "@/hooks/use-auth";
import { useLocale } from "@/hooks/use-locale";
import type { BreadcrumbEntry, DashboardRole } from "@/types/navigation";

const ICON_COMPONENTS: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Bookmark,
  CalendarCheck,
  Map,
  User,
  Store,
  ShieldCheck,
  ClipboardList,
  IndianRupee,
  BadgeCheck,
  Layers,
  Flag,
  Activity,
};

export interface DashboardShellProps {
  role: DashboardRole;
  breadcrumbs: readonly BreadcrumbEntry[];
  children: React.ReactNode;
}

export function DashboardShell({ role, breadcrumbs, children }: DashboardShellProps) {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { locale, toggleLocale } = useLocale();
  const { status, profile, signOut } = useAuth();
  const config = DASHBOARD_NAVIGATION[role];

  const handleSignOut = async () => {
    await signOut();
    router.push("/login");
    router.refresh();
  };

  const renderNavItems = (onNavigate?: () => void) => (
    <nav aria-label={`${config.title} sidebar`} className="flex flex-col gap-1">
      {config.items.map((item) => {
        const Icon = ICON_COMPONENTS[item.iconName] ?? LayoutDashboard;

        if (item.upcoming) {
          return (
            <div
              key={item.id}
              aria-disabled="true"
              title={`${item.label} — Scheduled for ${item.badge ?? "upcoming phase"}`}
              className="flex cursor-not-allowed items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-secondary-ink/75"
            >
              <span className="inline-flex items-center gap-2.5 truncate">
                <Icon className="size-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge && (
                <Badge variant="neutral" className="shrink-0 text-[10px]">
                  {item.badge}
                </Badge>
              )}
            </div>
          );
        }

        return (
          <Link
            key={item.id}
            href={item.href}
            onClick={onNavigate}
            className="flex items-center justify-between gap-2 rounded-xl bg-secondary px-3 py-2.5 text-sm font-semibold text-deep-green"
          >
            <span className="inline-flex items-center gap-2.5">
              <Icon className="size-4 shrink-0" />
              <span>{item.label}</span>
            </span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-cream">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-ink/45"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-border bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-border pb-4">
              <OoruNodiBrand size="sm" />
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close dashboard sidebar"
                className="inline-flex size-9 cursor-pointer items-center justify-center rounded-xl border border-border text-ink hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="mt-4">
              <p className="mb-2 px-3 text-[11px] font-bold tracking-wider text-secondary-ink uppercase">
                {config.accentLabel}
              </p>
              {renderNavItems(() => setSidebarOpen(false))}
            </div>
            <div className="mt-auto border-t border-border pt-4">
              <Button variant="secondary" size="sm" className="w-full" asChild>
                <Link href="/">
                  <ArrowLeft className="size-3.5" />
                  Back to Public Portal
                </Link>
              </Button>
            </div>
          </aside>
        </div>
      )}

      <div className="mx-auto flex max-w-[1440px]">
        {/* Desktop Persistent Sidebar */}
        <aside className="hidden min-h-screen w-68 shrink-0 flex-col border-r border-border bg-white p-5 lg:flex">
          <OoruNodiBrand size="sm" showKannada />
          <div className="mt-6 rounded-xl bg-secondary/70 p-3">
            <p className="text-[11px] font-bold tracking-wider text-forest uppercase">
              {config.accentLabel}
            </p>
            <p className="mt-0.5 text-sm font-bold text-ink">{config.title}</p>
          </div>

          <div className="mt-5 flex-1">
            <p className="mb-2 px-3 text-[11px] font-bold tracking-wider text-secondary-ink uppercase">
              Navigation
            </p>
            {renderNavItems()}
          </div>

          <div className="border-t border-border pt-4">
            <p className="mb-3 text-xs text-secondary-ink">
              Phase 1 layout shell. Role authentication activates in Phase 2.
            </p>
            <Button variant="secondary" size="sm" className="w-full" asChild>
              <Link href="/">
                <ArrowLeft className="size-3.5" />
                Public Portal
              </Link>
            </Button>
          </div>
        </aside>

        {/* Main Dashboard Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b border-border bg-white/95 backdrop-blur-md">
            <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Open dashboard sidebar"
                  className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border bg-white text-ink hover:bg-secondary lg:hidden"
                >
                  <Menu className="size-5" />
                </button>
                <div className="min-w-0">
                  <Breadcrumbs items={breadcrumbs} />
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={toggleLocale}
                  aria-label="Toggle language"
                >
                  <Globe className="size-4 text-forest" />
                  <span className="hidden sm:inline">
                    {locale === "en" ? "ಕನ್ನಡ" : "English"}
                  </span>
                </Button>
                {status === "authenticated" && profile ? (
                  <>
                    <Badge variant="forest" className="hidden sm:inline-flex">
                      {profile.full_name}
                    </Badge>
                    <Button variant="secondary" size="sm" onClick={handleSignOut}>
                      <LogOut className="size-3.5" />
                      Logout
                    </Button>
                  </>
                ) : (
                  <Badge variant="gold">Protected Shell</Badge>
                )}
              </div>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
