"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  Compass,
  Heart,
  HelpCircle,
  Home,
  LayoutDashboard,
  LogOut,
  Luggage,
  Receipt,
  Settings,
  Store,
  User,
} from "lucide-react";

import { OoruNodiBrand } from "@/components/branding/OoruNodiBrand";
import { Container } from "@/components/common/Container";
import { useAuth } from "@/hooks/use-auth";
import { resolveDashboardRoute, resolvePrimaryRole } from "@/lib/auth-validation";
import { cn } from "@/lib/utils";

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

function getInitials(name: string | undefined): string {
  if (!name) return "ON";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { status, profile, signOut } = useAuth();
  const headerRef = useRef<HTMLElement | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState<"desktop" | "mobile" | null>(null);

  const isAuthenticated = status === "authenticated" && Boolean(profile);
  const primaryRole = profile ? resolvePrimaryRole(profile.roles) : null;
  const isTourist = Boolean(profile?.roles.includes("tourist") && primaryRole === "tourist");
  const isBusinessOwner = Boolean(profile?.roles.includes("business_owner"));
  const detailHeader = resolvePublicDetailHeader(pathname);

  const dashboardHref = profile ? resolveDashboardRoute(profile.roles) : "/login";
  const tripsHref =
    primaryRole === "business"
      ? "/business/bookings"
      : primaryRole === "admin"
        ? "/admin/finance"
        : primaryRole === "tourist"
          ? "/tourist/bookings"
          : `/login?next=${encodeURIComponent("/tourist/bookings")}`;
  const accountLinkHref = isAuthenticated ? "/account" : "/login";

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
        setAccountMenuOpen(null);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAccountMenuOpen(null);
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
    setAccountMenuOpen(null);
    await signOut();
    router.replace("/");
    router.refresh();
  };

  const navItems = [
    {
      id: "home",
      label: "Home",
      href: "/",
      icon: Home,
      active: pathname === "/",
    },
    {
      id: "explore",
      label: "Explore",
      href: "/explore",
      icon: Compass,
      active:
        pathname.startsWith("/explore") ||
        pathname.startsWith("/destinations") ||
        pathname.startsWith("/districts") ||
        pathname.startsWith("/categories") ||
        pathname.startsWith("/services") ||
        pathname.startsWith("/businesses") ||
        pathname.startsWith("/culture") ||
        pathname.startsWith("/events") ||
        pathname.startsWith("/map") ||
        pathname.startsWith("/search"),
    },
    {
      id: "trips",
      label: "Trips",
      href: tripsHref,
      icon: Luggage,
      active: pathname.startsWith("/tourist/bookings") || pathname.startsWith("/business/bookings"),
    },
    {
      id: "account",
      label: "Account",
      href: accountLinkHref,
      icon: User,
      active:
        pathname === "/account" ||
        pathname === "/tourist" ||
        pathname.startsWith("/tourist/profile") ||
        pathname.startsWith("/tourist/payments") ||
        pathname.startsWith("/tourist/settings") ||
        pathname.startsWith("/tourist/saved") ||
        pathname === "/business" ||
        pathname === "/admin",
    },
  ] as const;

  const touristMenuLinks = [
    { label: "My Profile", href: "/tourist/profile", icon: User },
    { label: "My Trips", href: "/tourist/bookings", icon: Luggage },
    { label: "Saved Places", href: "/tourist/saved", icon: Heart },
    { label: "Payments & Refunds", href: "/tourist/payments", icon: Receipt },
    isBusinessOwner
      ? { label: "Business Portal", href: "/business", icon: Store }
      : { label: "List Your Business", href: "/register/business", icon: Store },
    { label: "Help & Support", href: "/contact", icon: HelpCircle },
    { label: "Account Settings", href: "/tourist/settings", icon: Settings },
  ] as const;

  const renderDropdownMenu = () => {
    if (!profile) return null;
    return (
      <div
        role="menu"
        aria-label="Account actions"
        className="oon-fade-up absolute top-full right-0 z-50 mt-2 w-64 rounded-2xl border border-[#E7E2D8] bg-white p-2 shadow-xl"
      >
        <div className="flex items-center gap-2.5 border-b border-[#E7E2D8] px-3 py-2.5">
          <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#E7E2D8] bg-[#EEF5F1] text-xs font-bold text-[#0E5B37]">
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
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#172B24]">{profile.full_name}</p>
            <p className="truncate text-xs font-medium text-[#0E5B37]">{roleLabel}</p>
          </div>
        </div>

        <div className="mt-1 space-y-0.5">
          {isTourist ? (
            touristMenuLinks.map((entry) => {
              const Icon = entry.icon;
              return (
                <Link
                  key={entry.label}
                  href={entry.href}
                  role="menuitem"
                  onClick={() => setAccountMenuOpen(null)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#172B24] transition-colors hover:bg-[#FAF7F0]"
                >
                  <Icon className="size-4 text-[#0E5B37]" />
                  <span>{entry.label}</span>
                </Link>
              );
            })
          ) : (
            <>
              <Link
                href={dashboardHref}
                role="menuitem"
                onClick={() => setAccountMenuOpen(null)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-[#0E5B37] transition-colors hover:bg-[#0E5B37]/10"
              >
                <LayoutDashboard className="size-4" />
                <span>{primaryRole === "admin" ? "Admin Console" : "Business Portal"}</span>
              </Link>
              <Link
                href={primaryRole === "business" ? "/business/profile" : "/admin"}
                role="menuitem"
                onClick={() => setAccountMenuOpen(null)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#172B24] transition-colors hover:bg-[#FAF7F0]"
              >
                <User className="size-4 text-[#0E5B37]" />
                <span>My Profile</span>
              </Link>
              <Link
                href="/contact"
                role="menuitem"
                onClick={() => setAccountMenuOpen(null)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#172B24] transition-colors hover:bg-[#FAF7F0]"
              >
                <HelpCircle className="size-4 text-[#0E5B37]" />
                <span>Help &amp; Support</span>
              </Link>
            </>
          )}

          <div className="mt-1 border-t border-[#F0ECE2] pt-1">
            <button
              type="button"
              role="menuitem"
              onClick={handleLogout}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-[#C62828] transition-colors hover:bg-rose-50"
            >
              <LogOut className="size-4" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 border-b border-[#E7E2D8] bg-[#FAF7F0]/95 backdrop-blur-md"
    >
      <Container size="wide">
        <div className="flex h-16 items-center justify-between gap-3 sm:h-[74px]">
          {/* Left: Brand Lockup (desktop always; mobile on non-detail routes) */}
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
                className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#172B24] transition-colors hover:bg-black/5"
              >
                <ArrowLeft className="size-5" />
              </button>
              <span className="truncate text-sm font-semibold text-[#172B24]">
                {detailHeader.title}
              </span>
            </div>
          )}

          {/* Right (Desktop): Icon-above-label Nav + Divider + Login or Account */}
          <div className="hidden shrink-0 items-center gap-6 lg:flex">
            <nav aria-label="Primary navigation" className="flex items-center gap-6">
              {navItems.map((item) => {
                const Icon = item.icon;
                if (item.id === "account" && isAuthenticated && profile) {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        setAccountMenuOpen((prev) => (prev === "desktop" ? null : "desktop"))
                      }
                      aria-expanded={accountMenuOpen === "desktop"}
                      className={cn(
                        "relative flex cursor-pointer flex-col items-center justify-center gap-0.5 px-1.5 py-2 text-xs font-medium whitespace-nowrap transition-colors",
                        item.active || accountMenuOpen === "desktop"
                          ? "font-semibold text-[#0E5B37]"
                          : "text-[#38463E] hover:text-[#0E5B37]"
                      )}
                    >
                      <Icon
                        className={cn(
                          "size-[19px]",
                          item.active || accountMenuOpen === "desktop"
                            ? "text-[#0E5B37]"
                            : "text-[#49574F]"
                        )}
                        strokeWidth={item.active || accountMenuOpen === "desktop" ? 2.25 : 1.75}
                        aria-hidden="true"
                      />
                      <span>Account</span>
                      {(item.active || accountMenuOpen === "desktop") && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#0E5B37]"
                        />
                      )}
                    </button>
                  );
                }

                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={item.active ? "page" : undefined}
                    className={cn(
                      "relative flex flex-col items-center justify-center gap-0.5 px-1.5 py-2 text-xs font-medium whitespace-nowrap transition-colors",
                      item.active
                        ? "font-semibold text-[#0E5B37]"
                        : "text-[#38463E] hover:text-[#0E5B37]"
                    )}
                  >
                    <Icon
                      className={cn("size-[19px]", item.active ? "text-[#0E5B37]" : "text-[#49574F]")}
                      strokeWidth={item.active ? 2.25 : 1.75}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                    {item.active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#0E5B37]"
                      />
                    )}
                  </Link>
                );
              })}
            </nav>

            <span aria-hidden="true" className="h-7 w-px bg-[#DCD6CA]" />

            {isAuthenticated && profile ? (
              <div className="relative shrink-0">
                <button
                  type="button"
                  aria-expanded={accountMenuOpen === "desktop"}
                  aria-haspopup="menu"
                  aria-label="Account menu"
                  onClick={() =>
                    setAccountMenuOpen((prev) => (prev === "desktop" ? null : "desktop"))
                  }
                  className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-[#DDD6C8] bg-white pr-3 pl-1.5 text-sm font-semibold whitespace-nowrap text-[#172B24] transition-colors hover:border-[#0E5B37]/40"
                >
                  <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#EEF5F1] text-[11px] font-bold text-[#0E5B37]">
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
                  <span className="max-w-32 truncate">{profile.full_name}</span>
                  <ChevronDown
                    className={cn(
                      "size-3.5 shrink-0 text-[#5F6F66] transition-transform duration-150",
                      accountMenuOpen === "desktop" && "rotate-180"
                    )}
                  />
                </button>

                {accountMenuOpen === "desktop" && renderDropdownMenu()}
              </div>
            ) : (
              <Link
                href="/login"
                className="inline-flex min-h-[40px] items-center px-2 text-sm font-semibold text-[#0E5B37] transition-colors hover:text-[#064E3B]"
              >
                Login
              </Link>
            )}
          </div>

          {/* Right (Mobile & Tablet): Login or Authenticated Account Trigger */}
          <div className="flex shrink-0 items-center lg:hidden">
            {isAuthenticated && profile ? (
              <div className="relative">
                <button
                  type="button"
                  aria-expanded={accountMenuOpen === "mobile"}
                  aria-haspopup="menu"
                  aria-label="Mobile account menu"
                  onClick={() =>
                    setAccountMenuOpen((prev) => (prev === "mobile" ? null : "mobile"))
                  }
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-[#DDD6C8] bg-white pr-2.5 pl-1 text-xs font-semibold text-[#172B24]"
                >
                  <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#EEF5F1] text-[10px] font-bold text-[#0E5B37]">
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
                  <span className="max-w-[84px] truncate">{profile.full_name.split(" ")[0]}</span>
                </button>
                {accountMenuOpen === "mobile" && renderDropdownMenu()}
              </div>
            ) : (
              <Link
                href="/login"
                className="inline-flex min-h-[44px] items-center px-2 text-base font-medium text-[#0E5B37] transition-colors hover:text-[#064E3B]"
              >
                Login
              </Link>
            )}
          </div>
        </div>
      </Container>
    </header>
  );
}
