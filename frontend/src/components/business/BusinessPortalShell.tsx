"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Bell,
  CalendarClock,
  ChevronDown,
  FileBarChart2,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  QrCode,
  Settings,
  ShieldCheck,
  Star,
  Store,
  Ticket,
  User,
  Wallet,
  X,
} from "lucide-react";

import { OoruNodiBrand } from "@/components/branding/OoruNodiBrand";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import { fetchOwnerNotifications } from "@/services/business.service";
import type { BreadcrumbEntry } from "@/types/navigation";

interface BusinessNavLink {
  id: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const BUSINESS_SIDEBAR_ITEMS: readonly BusinessNavLink[] = [
  { id: "dashboard", label: "Dashboard", href: "/business", icon: LayoutDashboard },
  { id: "business-profile", label: "Business Profile", href: "/business/businesses", icon: Store },
  { id: "services", label: "My Services", href: "/business/services", icon: Package },
  { id: "pricing", label: "Pricing & Availability", href: "/business/pricing", icon: CalendarClock },
  { id: "bookings", label: "Bookings & Orders", href: "/business/bookings", icon: Ticket },
  { id: "qr", label: "QR Verification", href: "/business/qr", icon: QrCode },
  { id: "earnings", label: "Earnings & Settlements", href: "/business/earnings", icon: Wallet },
  { id: "reviews", label: "Reviews", href: "/business/reviews", icon: Star },
  { id: "reports", label: "Reports", href: "/business/reports", icon: FileBarChart2 },
  { id: "notifications", label: "Notifications", href: "/business/notifications", icon: Bell },
  { id: "verification", label: "Verification Status", href: "/business/verification", icon: ShieldCheck },
  { id: "settings", label: "Account Settings", href: "/business/profile", icon: Settings },
  { id: "support", label: "Help & Support", href: "/contact", icon: HelpCircle },
];

const BUSINESS_MOBILE_TABS = [
  { id: "home", label: "Home", href: "/business", icon: LayoutDashboard },
  { id: "services", label: "Services", href: "/business/services", icon: Package },
  { id: "bookings", label: "Bookings", href: "/business/bookings", icon: Ticket },
  { id: "earnings", label: "Earnings", href: "/business/earnings", icon: Wallet },
  { id: "account", label: "Account", href: "/business/profile", icon: User },
] as const;

function getInitials(name: string | undefined): string {
  if (!name) return "ON";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export interface BusinessPortalShellProps {
  breadcrumbs: readonly BreadcrumbEntry[];
  unreadCount?: number;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

export function BusinessPortalShell({
  breadcrumbs,
  unreadCount,
  headerActions,
  children,
}: BusinessPortalShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { status, profile, accessToken, signOut } = useAuth();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountDropdownOpen, setAccountDropdownOpen] = useState(false);
  const [fetchedUnread, setFetchedUnread] = useState(0);
  const accountRef = useRef<HTMLDivElement | null>(null);

  const resolvedUnread = unreadCount ?? fetchedUnread;

  useEffect(() => {
    if (unreadCount !== undefined || status !== "authenticated" || !accessToken) return;
    let active = true;
    fetchOwnerNotifications(accessToken)
      .then((res) => {
        if (active) setFetchedUnread(res.data.filter((n) => !n.is_read).length);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [unreadCount, status, accessToken]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const isNavActive = (href: string): boolean => {
    if (href === "/business") return pathname === "/business";
    if (href === "/business/pricing") {
      return pathname.startsWith("/business/pricing") || pathname.startsWith("/business/availability");
    }
    if (href === "/business/businesses") {
      return pathname.startsWith("/business/businesses") || pathname.startsWith("/business/register");
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleSignOut = async () => {
    setMobileMenuOpen(false);
    setAccountDropdownOpen(false);
    await signOut();
    router.replace("/");
    router.refresh();
  };

  const renderSidebarLinks = (onNavigate?: () => void) => (
    <nav aria-label="Business Portal navigation" className="flex flex-col gap-0.5">
      {BUSINESS_SIDEBAR_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = isNavActive(item.href);
        const showBadge = item.id === "notifications" && resolvedUnread > 0;
        return (
          <Link
            key={item.id}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors",
              active
                ? "bg-[#064E3B] font-semibold text-white shadow-2xs"
                : "text-[#35473E] hover:bg-[#EFECE3] hover:text-[#064E3B]"
            )}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Icon
                className={cn("size-4 shrink-0", active ? "text-[#F5B700]" : "text-[#5C7065]")}
                aria-hidden="true"
              />
              <span className="truncate">{item.label}</span>
            </span>
            {showBadge && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                  active ? "bg-[#F5B700] text-[#064E3B]" : "bg-[#126B45] text-white"
                )}
              >
                {resolvedUnread > 9 ? "9+" : resolvedUnread}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#FAF7F0] text-[#172B24]">
      {/* Mobile Secondary Menu Drawer (triggered from Top Bar or Account tab) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#064E3B]/35 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-[#E4DEC9] bg-[#FAF7F0]">
            <div className="flex h-14 items-center justify-between border-b border-[#E4DEC9] bg-white px-4">
              <OoruNodiBrand size="sm" href="/business" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close partner menu"
                className="inline-flex size-8 items-center justify-center rounded-lg text-[#49574F] hover:bg-[#FAF7F0]"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-4">
              {profile && (
                <div className="mb-3 rounded-xl border border-[#E4DEC9] bg-white px-3 py-2.5">
                  <p className="truncate text-xs font-semibold text-[#172B24]">{profile.full_name}</p>
                  <p className="truncate text-[11px] text-[#5C7065]">{profile.email}</p>
                </div>
              )}
              {renderSidebarLinks(() => setMobileMenuOpen(false))}
            </div>
            <div className="space-y-1.5 border-t border-[#E4DEC9] bg-white p-3">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium text-[#35473E] hover:bg-[#FAF7F0]"
              >
                <span>Public Website</span>
                <ArrowUpRight className="size-3.5 text-[#5C7065]" />
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-semibold text-rose-700 hover:bg-rose-50"
              >
                <LogOut className="size-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      <div className="flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-[#E4DEC9] bg-white lg:flex">
          <div className="flex h-16 items-center justify-between border-b border-[#EDE8D8] px-4">
            <OoruNodiBrand size="sm" href="/business" />
            <span className="rounded-full border border-[#E4DEC9] bg-[#FAF7F0] px-2 py-0.5 text-[10px] font-semibold text-[#064E3B]">
              Partner
            </span>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-4">{renderSidebarLinks()}</div>

          <div className="space-y-1 border-t border-[#EDE8D8] p-3">
            <Link
              href="/"
              className="flex items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium text-[#35473E] hover:bg-[#FAF7F0]"
            >
              <span>Public Website</span>
              <ArrowUpRight className="size-3.5 text-[#5C7065]" />
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-rose-700 hover:bg-rose-50"
            >
              <LogOut className="size-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Header */}
          <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#E4DEC9] bg-white/95 px-4 backdrop-blur-sm sm:h-16 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open partner navigation"
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-[#E4DEC9] bg-[#FAF7F0] text-[#064E3B] lg:hidden"
              >
                <Menu className="size-4" />
              </button>
              <div className="lg:hidden">
                <OoruNodiBrand size="sm" href="/business" />
              </div>
              <div className="hidden min-w-0 truncate lg:block">
                <Breadcrumbs items={breadcrumbs} />
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {headerActions}

              <Link
                href="/business/notifications"
                aria-label="Notifications"
                className="relative inline-flex size-9 items-center justify-center rounded-xl border border-[#E4DEC9] bg-[#FAF7F0] text-[#35473E] transition hover:border-[#126B45]/40 hover:text-[#064E3B]"
              >
                <Bell className="size-4" />
                {resolvedUnread > 0 && (
                  <span className="absolute -top-1 -right-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#126B45] px-1 text-[10px] font-bold text-white">
                    {resolvedUnread > 9 ? "9+" : resolvedUnread}
                  </span>
                )}
              </Link>

              {status === "authenticated" && profile && (
                <div ref={accountRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setAccountDropdownOpen((o) => !o)}
                    aria-expanded={accountDropdownOpen}
                    className="flex items-center gap-2 rounded-xl border border-[#E4DEC9] bg-white py-1 pr-2.5 pl-1.5 text-left hover:bg-[#FAF7F0]"
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#064E3B] text-[11px] font-bold text-white">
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
                    <span className="hidden max-w-[140px] truncate text-xs font-semibold text-[#172B24] sm:inline">
                      {profile.full_name}
                    </span>
                    <ChevronDown className="size-3.5 text-[#5C7065]" />
                  </button>

                  {accountDropdownOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-1.5 w-56 rounded-2xl border border-[#E4DEC9] bg-white p-1.5 shadow-lg"
                    >
                      <div className="border-b border-[#EDE8D8] px-3 py-2">
                        <p className="truncate text-xs font-semibold text-[#172B24]">
                          {profile.full_name}
                        </p>
                        <p className="truncate text-[11px] text-[#5C7065]">{profile.email}</p>
                      </div>
                      <div className="py-1">
                        <Link
                          href="/business/businesses"
                          onClick={() => setAccountDropdownOpen(false)}
                          className="flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium text-[#35473E] hover:bg-[#FAF7F0]"
                        >
                          <Store className="size-3.5 text-[#126B45]" />
                          <span>Business Profile</span>
                        </Link>
                        <Link
                          href="/business/profile"
                          onClick={() => setAccountDropdownOpen(false)}
                          className="flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium text-[#35473E] hover:bg-[#FAF7F0]"
                        >
                          <Settings className="size-3.5 text-[#126B45]" />
                          <span>Account Settings</span>
                        </Link>
                        <Link
                          href="/"
                          onClick={() => setAccountDropdownOpen(false)}
                          className="flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium text-[#35473E] hover:bg-[#FAF7F0]"
                        >
                          <ArrowUpRight className="size-3.5 text-[#5C7065]" />
                          <span>Public Website</span>
                        </Link>
                      </div>
                      <div className="border-t border-[#EDE8D8] pt-1">
                        <button
                          type="button"
                          onClick={handleSignOut}
                          className="flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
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

          {/* Content Area with bottom clearance for fixed 5-tab mobile bar */}
          <main className="mx-auto w-full max-w-[1380px] flex-1 p-4 pb-24 sm:p-6 lg:pb-8">
            {children}
          </main>
        </div>
      </div>

      {/* Fixed 5-Tab Business Mobile Bottom Nav */}
      <nav
        aria-label="Business mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E4DEC9] bg-white/98 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(6,78,59,0.06)] backdrop-blur-md lg:hidden"
      >
        <div className="grid w-full grid-cols-5">
          {BUSINESS_MOBILE_TABS.map((tab) => {
            const Icon = tab.icon;
            const isAccount = tab.id === "account";
            const active = isAccount
              ? pathname.startsWith("/business/profile") ||
                pathname.startsWith("/business/businesses") ||
                pathname.startsWith("/business/pricing") ||
                pathname.startsWith("/business/availability") ||
                pathname.startsWith("/business/qr") ||
                pathname.startsWith("/business/reviews") ||
                pathname.startsWith("/business/reports") ||
                pathname.startsWith("/business/notifications") ||
                pathname.startsWith("/business/verification")
              : tab.href === "/business"
                ? pathname === "/business"
                : pathname.startsWith(tab.href);

            if (isAccount) {
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Account and more business tools"
                  className={cn(
                    "flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 py-2 text-[11px] font-medium",
                    active ? "font-semibold text-[#064E3B]" : "text-[#5C7065]"
                  )}
                >
                  <Icon className="size-5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{tab.label}</span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-0.5 h-0.5 w-7 rounded-full",
                      active ? "bg-[#064E3B]" : "bg-transparent"
                    )}
                  />
                </button>
              );
            }

            return (
              <Link
                key={tab.id}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 py-2 text-[11px] font-medium",
                  active ? "font-semibold text-[#064E3B]" : "text-[#5C7065]"
                )}
              >
                <Icon className="size-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{tab.label}</span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 h-0.5 w-7 rounded-full",
                    active ? "bg-[#064E3B]" : "bg-transparent"
                  )}
                />
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
