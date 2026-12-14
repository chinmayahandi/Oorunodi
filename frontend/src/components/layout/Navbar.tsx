"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Store,
  User,
  UserCircle2,
  X,
} from "lucide-react";

import { OoruNodiBrand } from "@/components/branding/OoruNodiBrand";
import { Container } from "@/components/common/Container";
import { GlobalSearchInput } from "@/components/public/GlobalSearchInput";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EXPLORE_DROPDOWN_ITEMS, PUBLIC_NAV_ITEMS } from "@/config/site";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import { useAuth } from "@/hooks/use-auth";
import { resolveDashboardRoute, resolvePrimaryRole } from "@/lib/auth-validation";
import { cn } from "@/lib/utils";
import { fetchTouristNotifications } from "@/services/dashboard.service";

type DesktopMenuKey = "destinations" | "services" | "account";

function resolvePublicDetailHeader(pathname: string): { title: string; backHref: string } | null {
  if (pathname.startsWith("/services/") && pathname !== "/services") {
    return { title: "Experience Details", backHref: "/categories" };
  }
  if (pathname.startsWith("/destinations/") && pathname !== "/destinations") {
    return { title: "Destination Guide", backHref: "/destinations" };
  }
  if (pathname.startsWith("/districts/") && pathname !== "/districts") {
    return { title: "District Guide", backHref: "/districts" };
  }
  if (pathname.startsWith("/businesses/") && pathname !== "/businesses") {
    return { title: "Local Partner", backHref: "/businesses" };
  }
  if (pathname.startsWith("/events/") && pathname !== "/events") {
    return { title: "Event Details", backHref: "/events" };
  }
  return null;
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { status, profile, accessToken, signOut } = useAuth();
  const headerRef = useRef<HTMLElement | null>(null);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<DesktopMenuKey | null>(null);
  const [mobileAccordion, setMobileAccordion] = useState<"destinations" | "services" | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);

  const isAuthenticated = status === "authenticated" && Boolean(profile);
  const primaryRole = profile ? resolvePrimaryRole(profile.roles) : null;
  const detailHeader = resolvePublicDetailHeader(pathname);
  const notificationsHref =
    primaryRole === "business"
      ? "/business/notifications"
      : primaryRole === "tourist"
        ? "/tourist/notifications"
        : primaryRole === "admin"
          ? "/admin"
          : `/login?next=${encodeURIComponent("/tourist/notifications")}`;

  useEffect(() => {
    if (!isAuthenticated || primaryRole !== "tourist" || !accessToken) {
      setUnreadCount(0);
      return;
    }
    let active = true;
    fetchTouristNotifications(accessToken)
      .then((res) => {
        if (active) {
          setUnreadCount(res.data.filter((n) => !n.is_read).length);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isAuthenticated, primaryRole, accessToken]);
  const dashboardHref = profile ? resolveDashboardRoute(profile.roles) : "/login";
  const profileHref =
    primaryRole === "admin"
      ? "/admin"
      : primaryRole === "business"
        ? "/business/profile"
        : primaryRole === "tourist"
          ? "/tourist/profile"
          : "/unauthorized";

  const roleLabel =
    primaryRole === "admin"
      ? "Administrator"
      : primaryRole === "business"
        ? "Business Owner"
        : primaryRole === "tourist"
          ? "Tourist"
          : "Account";

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setOpenDropdown(null);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenDropdown(null);
        setMobileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const handleLogout = async () => {
    setOpenDropdown(null);
    setMobileOpen(false);
    await signOut();
    router.push("/");
    router.refresh();
  };

  const isLinkActive = (id: string, href: string) => {
    if (href === "/") return pathname === "/";
    if (id === "services") {
      return pathname.startsWith("/categories") || pathname.startsWith("/services");
    }
    if (id === "destinations") {
      return pathname.startsWith("/destinations") || pathname.startsWith("/districts");
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md"
    >
      <Container size="wide">
        <div className="flex h-14 items-center justify-between gap-2 lg:h-16 lg:gap-4">
          {/* Left: Non-shrinking Brand Logo + Name (desktop always, mobile main tabs) */}
          <div className={cn("shrink-0 items-center", detailHeader ? "hidden lg:flex" : "flex")}>
            <OoruNodiBrand size="md" />
          </div>

          {/* Left (Mobile Detail Pages): Back Button + Short Title */}
          {detailHeader && (
            <div className="flex min-w-0 items-center gap-1.5 lg:hidden">
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== "undefined" && window.history.length > 1) {
                    router.back();
                  } else {
                    router.push(detailHeader.backHref);
                  }
                }}
                aria-label="Go back"
                className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#172B24] transition-colors hover:bg-slate-100"
              >
                <ArrowLeft className="size-5" />
              </button>
              <span className="truncate text-sm font-semibold text-[#172B24]">
                {detailHeader.title}
              </span>
            </div>
          )}

          {/* Center: Compact Desktop Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden min-w-0 items-center gap-1 lg:flex xl:gap-1.5"
          >
            {PUBLIC_NAV_ITEMS.map((item) => {
              const active = isLinkActive(item.id, item.href);

              if (item.id === "destinations" || item.id === "services") {
                const key = item.id;
                const isOpen = openDropdown === key;
                return (
                  <div
                    key={item.id}
                    className="relative shrink-0"
                    onMouseEnter={() => setOpenDropdown(key)}
                    onMouseLeave={() => setOpenDropdown(null)}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-haspopup="true"
                      onClick={() => setOpenDropdown((prev) => (prev === key ? null : key))}
                      className={cn(
                        "inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
                        active || isOpen
                          ? "bg-[#126B45]/10 font-semibold text-[#064E3B]"
                          : "text-[#172B24] hover:bg-slate-100 hover:text-[#064E3B]"
                      )}
                    >
                      <span>{item.label}</span>
                      <ChevronDown
                        className={cn(
                          "size-3.5 shrink-0 transition-transform duration-150",
                          isOpen && "rotate-180"
                        )}
                      />
                    </button>

                    {isOpen && key === "destinations" && (
                      <div
                        role="menu"
                        aria-label="Destinations links"
                        className="absolute top-full left-0 z-50 mt-1.5 w-[520px] rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-xl"
                      >
                        <div className="mb-2 flex items-center justify-between px-2">
                          <span className="text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                            Karnataka Destinations &amp; Regions
                          </span>
                          <Link
                            href="/districts"
                            onClick={() => setOpenDropdown(null)}
                            className="text-xs font-semibold text-[#126B45] hover:underline"
                          >
                            All 31 Districts
                          </Link>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {EXPLORE_DROPDOWN_ITEMS.map((entry) => (
                            <Link
                              key={entry.href}
                              href={entry.href}
                              role="menuitem"
                              onClick={() => setOpenDropdown(null)}
                              className="flex flex-col rounded-xl p-2.5 transition-colors hover:bg-[#F8FAF9]"
                            >
                              <span className="text-sm font-semibold text-[#172B24]">
                                {entry.label}
                              </span>
                              <span className="mt-0.5 line-clamp-1 text-xs text-[#64748B]">
                                {entry.description}
                              </span>
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}

                    {isOpen && key === "services" && (
                      <div
                        role="menu"
                        aria-label="Tourism services"
                        className="absolute top-full left-0 z-50 mt-1.5 w-[520px] rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-xl"
                      >
                        <div className="mb-2 flex items-center justify-between px-2">
                          <span className="text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                            Tourism Service Categories
                          </span>
                          <Link
                            href="/categories"
                            onClick={() => setOpenDropdown(null)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#126B45] hover:underline"
                          >
                            <Badge variant="forest">8 Categories</Badge>
                          </Link>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {SERVICE_CATEGORIES.map((category) => (
                            <Link
                              key={category.id}
                              href={category.href}
                              role="menuitem"
                              onClick={() => setOpenDropdown(null)}
                              className="flex flex-col rounded-xl p-2.5 transition-colors hover:bg-[#F8FAF9]"
                            >
                              <span className="text-sm font-semibold text-[#172B24]">
                                {category.name}
                              </span>
                              <span className="mt-0.5 line-clamp-1 text-xs text-[#64748B]">
                                {category.description}
                              </span>
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={cn(
                    "shrink-0 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
                    active
                      ? "bg-[#126B45]/10 font-semibold text-[#064E3B]"
                      : "text-[#172B24] hover:bg-slate-100 hover:text-[#064E3B]"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Controls (Desktop): Search + Register Business + Sign In / Account Menu */}
          <div className="hidden shrink-0 items-center gap-2 lg:flex">
            <Button variant="ghost" size="icon" asChild aria-label="Search OoruNodi">
              <Link href="/search">
                <Search className="size-4 text-[#172B24]" />
              </Link>
            </Button>

            <Button variant="outline" size="sm" asChild className="whitespace-nowrap">
              <Link href="/register/business">
                <Store className="size-3.5 text-[#126B45]" />
                Register Business
              </Link>
            </Button>

            {isAuthenticated && profile ? (
              <div className="relative shrink-0">
                <button
                  type="button"
                  aria-expanded={openDropdown === "account"}
                  aria-haspopup="menu"
                  aria-label="Account menu"
                  onClick={() => setOpenDropdown((prev) => (prev === "account" ? null : "account"))}
                  className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm font-semibold whitespace-nowrap text-[#172B24] transition-colors hover:border-[#126B45]/40 hover:bg-[#F8FAF9]"
                >
                  <UserCircle2 className="size-4 shrink-0 text-[#126B45]" />
                  <span className="max-w-28 truncate">{profile.full_name}</span>
                  <ChevronDown
                    className={cn(
                      "size-3.5 shrink-0 text-[#64748B] transition-transform duration-150",
                      openDropdown === "account" && "rotate-180"
                    )}
                  />
                </button>

                {openDropdown === "account" && (
                  <div
                    role="menu"
                    aria-label="Account actions"
                    className="absolute top-full right-0 z-50 mt-1.5 w-60 rounded-2xl border border-[#E2E8F0] bg-white p-2 shadow-xl"
                  >
                    <div className="border-b border-[#E2E8F0] px-3 py-2">
                      <p className="truncate text-sm font-semibold text-[#172B24]">
                        {profile.full_name}
                      </p>
                      <p className="text-xs font-medium text-[#126B45]">{roleLabel}</p>
                    </div>
                    <div className="mt-1 space-y-0.5">
                      <Link
                        href={profileHref}
                        role="menuitem"
                        onClick={() => setOpenDropdown(null)}
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-[#172B24] transition-colors hover:bg-[#F8FAF9]"
                      >
                        <User className="size-4 text-[#126B45]" />
                        <span>My Profile</span>
                      </Link>
                      <Link
                        href={dashboardHref}
                        role="menuitem"
                        onClick={() => setOpenDropdown(null)}
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-[#064E3B] transition-colors hover:bg-[#126B45]/10"
                      >
                        <LayoutDashboard className="size-4 text-[#126B45]" />
                        <span>My Dashboard</span>
                      </Link>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-[#C62828] transition-colors hover:bg-rose-50"
                      >
                        <LogOut className="size-4" />
                        <span>Logout</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <Button variant="primary" size="sm" asChild className="whitespace-nowrap">
                <Link href="/login">Sign In</Link>
              </Button>
            )}
          </div>

          {/* Mobile & Tablet Top Header Controls */}
          <div className="flex shrink-0 items-center gap-1 lg:hidden">
            {detailHeader && (
              <Link
                href="/search"
                aria-label="Search Karnataka"
                className="inline-flex size-10 items-center justify-center rounded-xl text-[#172B24] transition-colors hover:bg-slate-100"
              >
                <Search className="size-4" />
              </Link>
            )}
            <Link
              href={notificationsHref}
              aria-label="Notifications"
              className="relative inline-flex size-10 items-center justify-center rounded-xl text-[#172B24] transition-colors hover:bg-slate-100"
            >
              <Bell className="size-4.5" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#126B45] px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Link>
            <Link
              href={isAuthenticated ? dashboardHref : "/login?next=%2Ftourist"}
              aria-label={isAuthenticated ? "Open account dashboard" : "Sign In"}
              className="inline-flex size-10 items-center justify-center rounded-xl text-[#126B45] transition-colors hover:bg-slate-100"
            >
              <UserCircle2 className="size-5" />
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-menu"
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              className="inline-flex size-10 cursor-pointer items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#172B24] hover:bg-slate-50"
            >
              {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div
            id="mobile-nav-menu"
            className="border-t border-[#E2E8F0] py-4 pb-6 lg:hidden"
          >
            <div className="mb-3">
              <GlobalSearchInput onNavigate={() => setMobileOpen(false)} />
            </div>

            <nav aria-label="Mobile navigation" className="flex flex-col gap-1.5">
              {PUBLIC_NAV_ITEMS.map((item) => {
                if (item.id === "destinations" || item.id === "services") {
                  const key = item.id;
                  const expanded = mobileAccordion === key;
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAF9]"
                    >
                      <button
                        type="button"
                        onClick={() => setMobileAccordion((prev) => (prev === key ? null : key))}
                        aria-expanded={expanded}
                        className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-sm font-semibold text-[#172B24]"
                      >
                        <span>{item.label}</span>
                        <ChevronDown
                          className={cn(
                            "size-4 text-[#64748B] transition-transform",
                            expanded && "rotate-180"
                          )}
                        />
                      </button>
                      {expanded && key === "destinations" && (
                        <div className="grid grid-cols-1 gap-1 border-t border-[#E2E8F0] bg-white p-2 sm:grid-cols-2">
                          {EXPLORE_DROPDOWN_ITEMS.map((entry) => (
                            <Link
                              key={entry.href}
                              href={entry.href}
                              onClick={() => setMobileOpen(false)}
                              className="rounded-lg px-3 py-2 text-xs font-medium text-[#172B24] hover:bg-[#F8FAF9]"
                            >
                              {entry.label}
                            </Link>
                          ))}
                        </div>
                      )}
                      {expanded && key === "services" && (
                        <div className="grid grid-cols-1 gap-1 border-t border-[#E2E8F0] bg-white p-2 sm:grid-cols-2">
                          {SERVICE_CATEGORIES.map((category) => (
                            <Link
                              key={category.id}
                              href={category.href}
                              onClick={() => setMobileOpen(false)}
                              className="rounded-lg px-3 py-2 text-xs font-medium text-[#172B24] hover:bg-[#F8FAF9]"
                            >
                              {category.name}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className="rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#172B24] hover:bg-[#F8FAF9]"
                  >
                    {item.label}
                  </Link>
                );
              })}

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <Link
                  href="/districts"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-medium text-[#172B24] hover:bg-[#F8FAF9]"
                >
                  All 31 Districts
                </Link>
                <Link
                  href="/map"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-medium text-[#172B24] hover:bg-[#F8FAF9]"
                >
                  Interactive Map
                </Link>
                <Link
                  href="/culture"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-medium text-[#172B24] hover:bg-[#F8FAF9]"
                >
                  Culture &amp; Heritage
                </Link>
                <Link
                  href="/events"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-medium text-[#172B24] hover:bg-[#F8FAF9]"
                >
                  Festivals &amp; Events
                </Link>
              </div>

              {isAuthenticated && profile ? (
                <div className="mt-3 space-y-2 border-t border-[#E2E8F0] pt-3">
                  <div className="px-1">
                    <p className="text-sm font-semibold text-[#172B24]">{profile.full_name}</p>
                    <p className="text-xs font-medium text-[#126B45]">{roleLabel}</p>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={profileHref} onClick={() => setMobileOpen(false)}>
                        Profile
                      </Link>
                    </Button>
                    <Button variant="secondary" size="sm" asChild>
                      <Link href={dashboardHref} onClick={() => setMobileOpen(false)}>
                        Account
                      </Link>
                    </Button>
                    <Button variant="ghost" size="sm" onClick={handleLogout}>
                      <LogOut className="size-3.5" />
                      Logout
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 space-y-2 border-t border-[#E2E8F0] pt-3">
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="primary" size="md" asChild>
                      <Link href="/login" onClick={() => setMobileOpen(false)}>
                        Sign In
                      </Link>
                    </Button>
                    <Button variant="outline" size="md" asChild>
                      <Link href="/register/tourist" onClick={() => setMobileOpen(false)}>
                        Sign Up
                      </Link>
                    </Button>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-[#F8FAF9] px-3 py-2 text-xs">
                    <Link
                      href="/register/business"
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex items-center gap-1.5 font-semibold text-[#126B45]"
                    >
                      <Store className="size-3.5" />
                      Register Business
                    </Link>
                    <Link
                      href="/login?portal=business"
                      onClick={() => setMobileOpen(false)}
                      className="font-medium text-[#64748B] hover:text-[#172B24]"
                    >
                      Partner Sign In
                    </Link>
                  </div>
                </div>
              )}
            </nav>
          </div>
        )}
      </Container>
    </header>
  );
}
