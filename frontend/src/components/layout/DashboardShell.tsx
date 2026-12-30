"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  Bell,
  Bookmark,
  Briefcase,
  CalendarClock,
  ChevronDown,
  FileBarChart2,
  HelpCircle,
  History,
  IndianRupee,
  Landmark,
  Layers,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Ticket,
  User,
  Users,
  Wallet,
  X,
} from "lucide-react";

import { OoruNodiBrand } from "@/components/branding/OoruNodiBrand";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { DASHBOARD_NAVIGATION } from "@/config/site";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import { fetchTouristNotifications } from "@/services/dashboard.service";
import type { BreadcrumbEntry, DashboardRole } from "@/types/navigation";

const ICON_COMPONENTS: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Map,
  User,
  Users,
  Store,
  ShieldCheck,
  BadgeCheck,
  Layers,
  Bell,
  Bookmark,
  CalendarClock,
  FileBarChart2,
  HelpCircle,
  History,
  IndianRupee,
  Landmark,
  Receipt,
  Settings,
  Sparkles,
  Star,
  Briefcase,
  Package,
  Ticket,
  Wallet,
};

const DASHBOARD_ROOTS = new Set(["/admin", "/business", "/tourist"]);

const TOURIST_SECONDARY_HEADERS: Record<string, { title: string; backHref: string }> = {
  "/tourist/payments": { title: "Payment History", backHref: "/tourist" },
  "/tourist/profile": { title: "My Profile", backHref: "/tourist" },
  "/tourist/reviews": { title: "My Reviews", backHref: "/tourist" },
  "/tourist/notifications": { title: "Notifications", backHref: "/tourist" },
  "/tourist/settings": { title: "Account & Security", backHref: "/tourist" },
};

export interface DashboardShellProps {
  role: DashboardRole;
  breadcrumbs: readonly BreadcrumbEntry[];
  unreadCount?: number;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

function getInitials(name: string | undefined): string {
  if (!name) return "ON";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function DashboardShell({
  role,
  breadcrumbs,
  unreadCount,
  headerActions,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [fetchedUnread, setFetchedUnread] = useState(0);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const { status, profile, accessToken, signOut } = useAuth();
  const config = DASHBOARD_NAVIGATION[role];
  const resolvedUnreadCount = unreadCount ?? fetchedUnread;
  const touristSubHeader = role === "tourist" ? TOURIST_SECONDARY_HEADERS[pathname] ?? null : null;

  useEffect(() => {
    if (role !== "tourist" || unreadCount !== undefined || status !== "authenticated" || !accessToken) {
      return;
    }
    let active = true;
    fetchTouristNotifications(accessToken)
      .then((res) => {
        if (active) {
          setFetchedUnread(res.data.filter((n) => !n.is_read).length);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [role, unreadCount, status, accessToken]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSignOut = async () => {
    setAccountMenuOpen(false);
    await signOut();
    router.replace("/");
    router.refresh();
  };

  const isRouteActive = (href: string): boolean => {
    if (DASHBOARD_ROOTS.has(href)) {
      return pathname === href;
    }
    if (href === "/contact") return pathname === "/contact";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const renderNavItems = (isCollapsed: boolean, onNavigate?: () => void) => (
    <nav aria-label={`${config.title} navigation`} className="flex flex-col gap-1">
      {config.items.map((item) => {
        const Icon = ICON_COMPONENTS[item.iconName] ?? LayoutDashboard;
        const active = isRouteActive(item.href);

        return (
          <Link
            key={item.id}
            href={item.href}
            title={isCollapsed ? item.label : undefined}
            onClick={onNavigate}
            className={cn(
              "group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
              isCollapsed && "justify-center px-2",
              active
                ? "bg-[#126B45]/10 font-semibold text-[#064E3B] ring-1 ring-inset ring-[#126B45]/20"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            )}
          >
            <Icon
              className={cn(
                "size-4 shrink-0 transition-colors",
                active ? "text-[#126B45]" : "text-slate-400 group-hover:text-slate-700"
              )}
            />
            {!isCollapsed && <span className="truncate">{item.label}</span>}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-64 max-w-[82vw] flex-col border-r border-slate-200 bg-white">
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4">
              <OoruNodiBrand size="sm" />
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close navigation drawer"
                className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-4">
              <p className="mb-2 px-2.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                {config.title}
              </p>
              {renderNavItems(false, () => setSidebarOpen(false))}
            </div>
            <div className="border-t border-slate-200 p-3 space-y-1">
              <Link
                href="/"
                className="flex items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <span>Public Website</span>
                <ArrowUpRight className="size-3.5 text-slate-400" />
              </Link>
              {status === "authenticated" && (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium text-rose-700 hover:bg-rose-50"
                >
                  <LogOut className="size-3.5" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      <div className="flex min-h-screen">
        {/* Desktop Collapsible Sidebar (240px expanded / 68px collapsed) */}
        <aside
          className={cn(
            "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-slate-200/90 bg-white transition-[width] duration-200 lg:flex",
            collapsed ? "w-[68px]" : "w-60"
          )}
        >
          <div
            className={cn(
              "flex h-14 items-center border-b border-slate-200/80 px-3",
              collapsed ? "justify-center" : "justify-between px-4"
            )}
          >
            {collapsed ? (
              <Link
                href="/"
                aria-label="OoruNodi"
                className="flex size-8 items-center justify-center rounded-lg bg-[#126B45] text-xs font-bold text-white"
              >
                ON
              </Link>
            ) : (
              <OoruNodiBrand size="sm" />
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-2.5 py-4">
            {!collapsed && (
              <div className="mb-3 flex items-center justify-between px-2.5">
                <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  {config.accentLabel}
                </span>
                <span className="h-1.5 w-1.5 rounded-full bg-[#F5B700]" aria-hidden="true" />
              </div>
            )}
            {renderNavItems(collapsed)}
          </div>

          <div className="border-t border-slate-200/80 p-2.5 space-y-1">
            <Link
              href="/"
              title={collapsed ? "Public Website" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900",
                collapsed && "justify-center"
              )}
            >
              <ArrowUpRight className="size-4 shrink-0 text-slate-400" />
              {!collapsed && <span>Public Website</span>}
            </Link>
          </div>
        </aside>

        {/* Main Workspace Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Compact Top Navigation */}
          <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200/90 bg-white/95 px-4 backdrop-blur-sm sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              {role === "tourist" ? (
                touristSubHeader ? (
                  <div className="flex min-w-0 items-center gap-1.5 lg:hidden">
                    <Link
                      href={touristSubHeader.backHref}
                      aria-label="Back to account"
                      className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100"
                    >
                      <ArrowLeft className="size-4.5" />
                    </Link>
                    <span className="truncate text-sm font-semibold text-slate-900">
                      {touristSubHeader.title}
                    </span>
                  </div>
                ) : (
                  <div className="shrink-0 lg:hidden">
                    <OoruNodiBrand size="sm" href="/" />
                  </div>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Open sidebar navigation"
                  className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 lg:hidden"
                >
                  <Menu className="size-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setCollapsed((prev) => !prev)}
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                className="hidden size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 lg:inline-flex"
              >
                {collapsed ? (
                  <PanelLeftOpen className="size-4" />
                ) : (
                  <PanelLeftClose className="size-4" />
                )}
              </button>

              <div className={cn("min-w-0 truncate", role === "tourist" ? "hidden lg:block" : "")}>
                <Breadcrumbs items={breadcrumbs} />
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {headerActions}

              {config.notificationsHref && (
                <Link
                  href={config.notificationsHref}
                  aria-label="Notifications"
                  className="relative inline-flex size-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                >
                  <Bell className="size-4" />
                  {resolvedUnreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#126B45] px-1 text-[10px] font-bold text-white">
                      {resolvedUnreadCount > 9 ? "9+" : resolvedUnreadCount}
                    </span>
                  )}
                </Link>
              )}

              {status === "authenticated" && profile && (
                <div ref={accountMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setAccountMenuOpen((o) => !o)}
                    aria-expanded={accountMenuOpen}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white py-1 pr-2.5 pl-1.5 text-left transition-colors hover:bg-slate-50"
                  >
                    <span className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-md bg-[#126B45]/10 text-[11px] font-bold text-[#064E3B]">
                      {profile.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={profile.avatar_url}
                          alt={profile.full_name}
                          className="size-full object-cover"
                        />
                      ) : (
                        getInitials(profile.full_name)
                      )}
                    </span>
                    <span className="hidden max-w-[140px] truncate text-xs font-semibold text-slate-800 sm:inline">
                      {profile.full_name}
                    </span>
                    <ChevronDown className="size-3.5 text-slate-400" />
                  </button>

                  {accountMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-1.5 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
                    >
                      <div className="border-b border-slate-100 px-2.5 py-2">
                        <p className="truncate text-xs font-semibold text-slate-900">
                          {profile.full_name}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">{profile.email}</p>
                      </div>
                      <div className="py-1">
                        <Link
                          href={config.profileHref}
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <User className="size-3.5 text-slate-400" />
                          <span>{role === "admin" ? "Console Overview" : "Profile Settings"}</span>
                        </Link>
                        <Link
                          href="/"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <ArrowUpRight className="size-3.5 text-slate-400" />
                          <span>Public Website</span>
                        </Link>
                      </div>
                      <div className="border-t border-slate-100 pt-1">
                        <button
                          type="button"
                          onClick={handleSignOut}
                          className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                        >
                          <LogOut className="size-3.5" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </header>

          {/* Compact Content Container */}
          <main
            className={cn(
              "mx-auto w-full max-w-[1380px] flex-1 p-4 sm:p-6",
              role === "tourist" && "pb-24 lg:pb-6"
            )}
          >
            {children}
          </main>
        </div>
      </div>

      {role === "tourist" && <MobileBottomNav />}
    </div>
  );
}
