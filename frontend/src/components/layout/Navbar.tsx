"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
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

type DesktopMenuKey = "destinations" | "experiences" | "more" | "account";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { status, profile, signOut } = useAuth();
  const headerRef = useRef<HTMLElement | null>(null);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<DesktopMenuKey | null>(null);
  const [mobileAccordion, setMobileAccordion] = useState<"destinations" | "experiences" | null>(null);

  const isAuthenticated = status === "authenticated" && Boolean(profile);
  const primaryRole = profile ? resolvePrimaryRole(profile.roles) : null;
  const dashboardHref = profile ? resolveDashboardRoute(profile.roles) : "/login";
  const profileHref =
    primaryRole === "admin"
      ? "/admin"
      : primaryRole === "business"
        ? "/business#profile"
        : primaryRole === "tourist"
          ? "/tourist#profile"
          : "/unauthorized";

  const roleLabel =
    primaryRole === "admin"
      ? "Administrator"
      : primaryRole === "business"
        ? "Business Owner"
        : primaryRole === "tourist"
          ? "Tourist"
          : "Account";

  // Close open menus on outside click or Escape key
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

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 border-b border-border/80 bg-cream/95 backdrop-blur-md"
    >
      <Container size="wide">
        <div className="flex h-16 items-center justify-between gap-4 sm:h-[72px] xl:gap-6">
          {/* Left: Non-shrinking Brand Anchor */}
          <div className="flex shrink-0 items-center">
            <OoruNodiBrand size="md" />
          </div>

          {/* Center: Adaptive Single-Row Desktop Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden min-w-0 items-center gap-1 lg:flex xl:gap-1.5"
          >
            {PUBLIC_NAV_ITEMS.map((item) => {
              if (item.id === "destinations" || item.id === "experiences") {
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
                        "inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-2 text-sm font-semibold whitespace-nowrap text-ink transition-colors hover:bg-secondary hover:text-deep-green",
                        isOpen && "bg-secondary text-deep-green"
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
                        className="absolute top-full left-0 z-50 mt-1.5 w-[540px] rounded-2xl border border-border bg-white p-3 shadow-xl"
                      >
                        <div className="mb-2 flex items-center justify-between px-2">
                          <span className="text-xs font-bold tracking-wide text-secondary-ink uppercase">
                            Explore Karnataka
                          </span>
                          <Link
                            href="/districts"
                            onClick={() => setOpenDropdown(null)}
                            className="text-xs font-semibold text-forest hover:underline"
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
                              className="flex flex-col rounded-xl p-2.5 transition-colors hover:bg-secondary/70"
                            >
                              <span className="text-sm font-semibold text-ink">{entry.label}</span>
                              <span className="mt-0.5 line-clamp-1 text-xs text-secondary-ink">
                                {entry.description}
                              </span>
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}

                    {isOpen && key === "experiences" && (
                      <div
                        role="menu"
                        aria-label="Tourism experiences"
                        className="absolute top-full left-0 z-50 mt-1.5 w-[520px] rounded-2xl border border-border bg-white p-3 shadow-xl"
                      >
                        <div className="mb-2 flex items-center justify-between px-2">
                          <span className="text-xs font-bold tracking-wide text-secondary-ink uppercase">
                            Local Experiences
                          </span>
                          <Link
                            href="/categories"
                            onClick={() => setOpenDropdown(null)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest hover:underline"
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
                              className="flex flex-col rounded-xl p-2.5 transition-colors hover:bg-secondary/70"
                            >
                              <span className="text-sm font-semibold text-ink">{category.name}</span>
                              <span className="mt-0.5 line-clamp-1 text-xs text-secondary-ink">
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

              // Move secondary links into "More" dropdown on 1024px-1279px laptops so nav never crowds
              const isSecondaryOnLaptop = item.id === "culture" || item.id === "events";
              const isActive =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={cn(
                    "shrink-0 rounded-xl px-2.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors",
                    isSecondaryOnLaptop && "hidden xl:inline-flex",
                    isActive
                      ? "bg-secondary text-deep-green"
                      : "text-ink hover:bg-secondary/70 hover:text-deep-green"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}

            {/* Laptop (1024px–1279px) More Menu for Culture & Heritage + Events */}
            <div
              className="relative shrink-0 xl:hidden"
              onMouseEnter={() => setOpenDropdown("more")}
              onMouseLeave={() => setOpenDropdown(null)}
            >
              <button
                type="button"
                aria-expanded={openDropdown === "more"}
                aria-haspopup="true"
                onClick={() => setOpenDropdown((prev) => (prev === "more" ? null : "more"))}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-2 text-sm font-semibold whitespace-nowrap text-ink transition-colors hover:bg-secondary hover:text-deep-green",
                  openDropdown === "more" && "bg-secondary text-deep-green"
                )}
              >
                <span>More</span>
                <ChevronDown
                  className={cn(
                    "size-3.5 shrink-0 transition-transform duration-150",
                    openDropdown === "more" && "rotate-180"
                  )}
                />
              </button>

              {openDropdown === "more" && (
                <div
                  role="menu"
                  aria-label="Additional navigation"
                  className="absolute top-full right-0 z-50 mt-1.5 w-56 rounded-2xl border border-border bg-white p-2 shadow-xl"
                >
                  <Link
                    href="/culture"
                    role="menuitem"
                    onClick={() => setOpenDropdown(null)}
                    className="block rounded-xl px-3 py-2 text-sm font-semibold text-ink hover:bg-secondary/70"
                  >
                    Culture &amp; Heritage
                  </Link>
                  <Link
                    href="/events"
                    role="menuitem"
                    onClick={() => setOpenDropdown(null)}
                    className="block rounded-xl px-3 py-2 text-sm font-semibold text-ink hover:bg-secondary/70"
                  >
                    Events
                  </Link>
                  <Link
                    href="/register/business"
                    role="menuitem"
                    onClick={() => setOpenDropdown(null)}
                    className="block rounded-xl px-3 py-2 text-sm font-semibold text-forest hover:bg-secondary/70"
                  >
                    List Your Business
                  </Link>
                </div>
              )}
            </div>
          </nav>

          {/* Right Controls: Search + Account Menu / Auth */}
          <div className="hidden shrink-0 items-center gap-2 lg:flex">
            <div className="hidden w-48 2xl:block">
              <GlobalSearchInput />
            </div>
            <Button
              variant="ghost"
              size="icon"
              asChild
              aria-label="Search OoruNodi"
              className="2xl:hidden"
            >
              <Link href="/search">
                <Search className="size-4" />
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
                  className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-border bg-white px-3 text-sm font-semibold whitespace-nowrap text-ink shadow-xs transition-colors hover:border-forest/40 hover:bg-secondary/60"
                >
                  <UserCircle2 className="size-4 shrink-0 text-forest" />
                  <span className="max-w-28 truncate">{profile.full_name}</span>
                  <ChevronDown
                    className={cn(
                      "size-3.5 shrink-0 text-secondary-ink transition-transform duration-150",
                      openDropdown === "account" && "rotate-180"
                    )}
                  />
                </button>

                {openDropdown === "account" && (
                  <div
                    role="menu"
                    aria-label="Account actions"
                    className="absolute top-full right-0 z-50 mt-1.5 w-60 rounded-2xl border border-border bg-white p-2 shadow-xl"
                  >
                    <div className="border-b border-border/70 px-3 py-2">
                      <p className="truncate text-sm font-bold text-ink">{profile.full_name}</p>
                      <p className="text-xs font-medium text-forest">{roleLabel}</p>
                    </div>
                    <div className="mt-1 space-y-0.5">
                      <Link
                        href={profileHref}
                        role="menuitem"
                        onClick={() => setOpenDropdown(null)}
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-secondary/70"
                      >
                        <User className="size-4 text-forest" />
                        <span>My Profile</span>
                      </Link>
                      <Link
                        href={dashboardHref}
                        role="menuitem"
                        onClick={() => setOpenDropdown(null)}
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-deep-green transition-colors hover:bg-secondary"
                      >
                        <LayoutDashboard className="size-4 text-forest" />
                        <span>My Dashboard</span>
                      </Link>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-cultural transition-colors hover:bg-cultural/10"
                      >
                        <LogOut className="size-4" />
                        <span>Logout</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex shrink-0 items-center gap-1.5">
                <Button variant="secondary" size="sm" asChild className="whitespace-nowrap">
                  <Link href="/login">Sign In</Link>
                </Button>
                <Button variant="primary" size="sm" asChild className="whitespace-nowrap">
                  <Link href="/register">Sign Up</Link>
                </Button>
              </div>
            )}
          </div>

          {/* Mobile & Tablet Action Controls */}
          <div className="flex shrink-0 items-center gap-1 lg:hidden">
            <Button variant="ghost" size="icon" asChild aria-label="Search Karnataka">
              <Link href="/search">
                <Search className="size-4" />
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              asChild
              aria-label={isAuthenticated ? "Open account dashboard" : "Sign In"}
              className="hidden min-[360px]:inline-flex"
            >
              <Link href={isAuthenticated ? dashboardHref : "/login"}>
                <UserCircle2 className="size-4 text-forest" />
              </Link>
            </Button>
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-menu"
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              className="inline-flex size-10 cursor-pointer items-center justify-center rounded-xl border border-border bg-white text-ink hover:bg-secondary"
            >
              {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Navigation Drawer */}
        {mobileOpen && (
          <div id="mobile-nav-menu" className="border-t border-border py-4 lg:hidden">
            <div className="mb-3">
              <GlobalSearchInput onNavigate={() => setMobileOpen(false)} />
            </div>

            <nav aria-label="Mobile navigation" className="flex flex-col gap-1.5">
              {PUBLIC_NAV_ITEMS.map((item) => {
                if (item.id === "destinations" || item.id === "experiences") {
                  const key = item.id;
                  const expanded = mobileAccordion === key;
                  return (
                    <div key={item.id} className="rounded-xl border border-border/70 bg-white/80">
                      <button
                        type="button"
                        onClick={() => setMobileAccordion((prev) => (prev === key ? null : key))}
                        aria-expanded={expanded}
                        className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-sm font-semibold text-ink"
                      >
                        <span>{item.label}</span>
                        <ChevronDown
                          className={cn(
                            "size-4 text-secondary-ink transition-transform",
                            expanded && "rotate-180"
                          )}
                        />
                      </button>
                      {expanded && key === "destinations" && (
                        <div className="grid grid-cols-1 gap-1 border-t border-border/60 p-2 sm:grid-cols-2">
                          {EXPLORE_DROPDOWN_ITEMS.map((entry) => (
                            <Link
                              key={entry.href}
                              href={entry.href}
                              onClick={() => setMobileOpen(false)}
                              className="rounded-lg px-3 py-2 text-xs font-semibold text-ink hover:bg-secondary"
                            >
                              {entry.label}
                            </Link>
                          ))}
                        </div>
                      )}
                      {expanded && key === "experiences" && (
                        <div className="grid grid-cols-1 gap-1 border-t border-border/60 p-2 sm:grid-cols-2">
                          {SERVICE_CATEGORIES.map((category) => (
                            <Link
                              key={category.id}
                              href={category.href}
                              onClick={() => setMobileOpen(false)}
                              className="rounded-lg px-3 py-2 text-xs font-semibold text-ink hover:bg-secondary"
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
                    className="rounded-xl px-3.5 py-2.5 text-sm font-semibold text-ink hover:bg-secondary"
                  >
                    {item.label}
                  </Link>
                );
              })}

              {isAuthenticated && profile ? (
                <div className="mt-3 space-y-2 border-t border-border pt-3">
                  <div className="px-1">
                    <p className="text-sm font-bold text-ink">{profile.full_name}</p>
                    <p className="text-xs font-medium text-forest">{roleLabel}</p>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Button variant="ghost" size="md" asChild>
                      <Link href={profileHref} onClick={() => setMobileOpen(false)}>
                        My Profile
                      </Link>
                    </Button>
                    <Button variant="secondary" size="md" asChild>
                      <Link href={dashboardHref} onClick={() => setMobileOpen(false)}>
                        My Dashboard
                      </Link>
                    </Button>
                    <Button variant="ghost" size="md" onClick={handleLogout}>
                      <LogOut className="size-4" />
                      Logout
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 space-y-2 border-t border-border pt-3">
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="secondary" size="md" asChild>
                      <Link href="/login" onClick={() => setMobileOpen(false)}>
                        Sign In
                      </Link>
                    </Button>
                    <Button variant="primary" size="md" asChild>
                      <Link href="/register" onClick={() => setMobileOpen(false)}>
                        Sign Up
                      </Link>
                    </Button>
                  </div>
                  <Button variant="outline" size="md" className="w-full" asChild>
                    <Link href="/register/business" onClick={() => setMobileOpen(false)}>
                      <Store className="size-4" />
                      List Your Business
                    </Link>
                  </Button>
                </div>
              )}
            </nav>
          </div>
        )}
      </Container>
    </header>
  );
}
