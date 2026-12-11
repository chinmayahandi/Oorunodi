"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, Globe, LayoutDashboard, LogOut, Menu, Search, Store, X } from "lucide-react";

import { OoruNodiBrand } from "@/components/branding/OoruNodiBrand";
import { Container } from "@/components/common/Container";
import { GlobalSearchInput } from "@/components/public/GlobalSearchInput";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EXPLORE_DROPDOWN_ITEMS, PUBLIC_NAV_ITEMS } from "@/config/site";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import { useAuth } from "@/hooks/use-auth";
import { useLocale } from "@/hooks/use-locale";
import { resolveDashboardRoute } from "@/lib/auth-validation";
import { cn } from "@/lib/utils";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { locale, toggleLocale, t } = useLocale();
  const { status, profile, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<"explore" | "services" | null>(null);
  const [mobileAccordion, setMobileAccordion] = useState<"explore" | "services" | null>(null);

  const isAuthenticated = status === "authenticated" && Boolean(profile);
  const dashboardHref = profile ? resolveDashboardRoute(profile.roles) : "/";

  const handleLogout = async () => {
    await signOut();
    setMobileOpen(false);
    router.push("/");
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-cream/95 backdrop-blur-md">
      <Container>
        <div className="flex h-16 items-center justify-between gap-2 sm:h-[72px]">
          <OoruNodiBrand size="md" showKannada />

          {/* Desktop Primary Navigation */}
          <nav aria-label="Primary navigation" className="hidden items-center gap-0.5 xl:flex">
            {PUBLIC_NAV_ITEMS.map((item) => {
              if (item.id === "explore" || item.id === "services") {
                const key = item.id;
                const isOpen = openDropdown === key;
                return (
                  <div
                    key={item.id}
                    className="relative"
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
                      <span>{locale === "kn" ? item.labelKn : item.label}</span>
                      <ChevronDown
                        className={cn(
                          "size-3.5 transition-transform duration-150",
                          isOpen && "rotate-180"
                        )}
                      />
                    </button>

                    {isOpen && key === "explore" && (
                      <div
                        role="menu"
                        aria-label="Explore Karnataka links"
                        className="absolute top-full left-0 z-50 mt-1.5 w-[560px] rounded-2xl border border-border bg-white p-3 shadow-xl"
                      >
                        <div className="mb-2 flex items-center justify-between px-2">
                          <span className="text-xs font-bold tracking-wide text-secondary-ink uppercase">
                            {t("Explore Karnataka", "ಕರ್ನಾಟಕ ಅನ್ವೇಷಿಸಿ")}
                          </span>
                          <Link
                            href="/explore"
                            onClick={() => setOpenDropdown(null)}
                            className="text-xs font-semibold text-forest hover:underline"
                          >
                            {t("Explore Hub", "ಎಲ್ಲಾ ವಿಭಾಗಗಳು")}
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
                              <span className="text-sm font-semibold text-ink">
                                {locale === "kn" ? entry.labelKn : entry.label}
                              </span>
                              <span className="mt-0.5 line-clamp-1 text-xs text-secondary-ink">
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
                        aria-label="Tourism service categories"
                        className="absolute top-full left-0 z-50 mt-1.5 w-[540px] rounded-2xl border border-border bg-white p-3 shadow-xl"
                      >
                        <div className="mb-2 flex items-center justify-between px-2">
                          <span className="text-xs font-bold tracking-wide text-secondary-ink uppercase">
                            {t("Karnataka Tourism Services", "ಕರ್ನಾಟಕ ಪ್ರವಾಸಿ ಸೇವೆಗಳು")}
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
                              <span className="text-sm font-semibold text-ink">
                                {locale === "kn" ? category.nameKn : category.name}
                              </span>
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

              const isActive = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={cn(
                    "rounded-xl px-2.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors",
                    isActive
                      ? "bg-secondary text-deep-green"
                      : "text-ink hover:bg-secondary/70 hover:text-deep-green"
                  )}
                >
                  {locale === "kn" ? item.labelKn : item.label}
                </Link>
              );
            })}
          </nav>

          {/* Desktop Right Controls */}
          <div className="hidden items-center gap-1.5 lg:flex">
            <div className="hidden w-52 2xl:block">
              <GlobalSearchInput />
            </div>
            <Button
              variant="ghost"
              size="icon"
              asChild
              aria-label="Open search page"
              className="2xl:hidden"
            >
              <Link href="/search">
                <Search className="size-4" />
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleLocale}
              aria-label="Switch language between English and Kannada"
              className="gap-1.5 px-2.5"
            >
              <Globe className="size-4 text-forest" />
              <span>{locale === "en" ? "ಕನ್ನಡ" : "English"}</span>
            </Button>

            {isAuthenticated && profile ? (
              <>
                <Button variant="secondary" size="sm" asChild>
                  <Link href={dashboardHref}>
                    <LayoutDashboard className="size-3.5" />
                    <span className="max-w-28 truncate">{profile.full_name}</span>
                  </Link>
                </Button>
                <Button variant="ghost" size="sm" onClick={handleLogout}>
                  <LogOut className="size-3.5" />
                  {t("Logout", "ಲಾಗ್‌ಔಟ್")}
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" size="sm" asChild className="hidden xl:inline-flex">
                  <Link href="/register/business">
                    <Store className="size-3.5 text-sunset" />
                    {t("Register Business", "ಉದ್ಯಮ ನೋಂದಣಿ")}
                  </Link>
                </Button>
                <Button variant="secondary" size="sm" asChild>
                  <Link href="/login">{t("Login", "ಲಾಗಿನ್")}</Link>
                </Button>
                <Button variant="primary" size="sm" asChild>
                  <Link href="/register">{t("Register", "ನೋಂದಣಿ")}</Link>
                </Button>
              </>
            )}
          </div>

          {/* Mobile/Tablet Action Controls */}
          <div className="flex items-center gap-1.5 xl:hidden">
            <Button
              variant="ghost"
              size="icon"
              asChild
              aria-label="Search Karnataka"
              className="lg:hidden"
            >
              <Link href="/search">
                <Search className="size-4" />
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleLocale}
              aria-label="Switch language between English and Kannada"
              className="px-2 lg:hidden"
            >
              <Globe className="size-4 text-forest" />
              <span className="text-xs font-semibold">{locale === "en" ? "KN" : "EN"}</span>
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
          <div id="mobile-nav-menu" className="border-t border-border py-4 xl:hidden">
            <div className="mb-3">
              <GlobalSearchInput onNavigate={() => setMobileOpen(false)} />
            </div>

            <nav aria-label="Mobile navigation" className="flex flex-col gap-1.5">
              {PUBLIC_NAV_ITEMS.map((item) => {
                if (item.id === "explore" || item.id === "services") {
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
                        <span>{locale === "kn" ? item.labelKn : item.label}</span>
                        <ChevronDown
                          className={cn(
                            "size-4 text-secondary-ink transition-transform",
                            expanded && "rotate-180"
                          )}
                        />
                      </button>
                      {expanded && key === "explore" && (
                        <div className="grid grid-cols-1 gap-1 border-t border-border/60 p-2 sm:grid-cols-2">
                          {EXPLORE_DROPDOWN_ITEMS.map((entry) => (
                            <Link
                              key={entry.href}
                              href={entry.href}
                              onClick={() => setMobileOpen(false)}
                              className="rounded-lg px-3 py-2 text-xs font-semibold text-ink hover:bg-secondary"
                            >
                              {locale === "kn" ? entry.labelKn : entry.label}
                            </Link>
                          ))}
                        </div>
                      )}
                      {expanded && key === "services" && (
                        <div className="grid grid-cols-1 gap-1 border-t border-border/60 p-2 sm:grid-cols-2">
                          {SERVICE_CATEGORIES.map((category) => (
                            <Link
                              key={category.id}
                              href={category.href}
                              onClick={() => setMobileOpen(false)}
                              className="rounded-lg px-3 py-2 text-xs font-semibold text-ink hover:bg-secondary"
                            >
                              {locale === "kn" ? category.nameKn : category.name}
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
                    {locale === "kn" ? item.labelKn : item.label}
                  </Link>
                );
              })}

              {isAuthenticated && profile ? (
                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3 lg:hidden">
                  <Button variant="secondary" size="md" asChild>
                    <Link href={dashboardHref} onClick={() => setMobileOpen(false)}>
                      Dashboard
                    </Link>
                  </Button>
                  <Button variant="ghost" size="md" onClick={handleLogout}>
                    <LogOut className="size-4" />
                    {t("Logout", "ಲಾಗ್‌ಔಟ್")}
                  </Button>
                </div>
              ) : (
                <div className="mt-3 space-y-2 border-t border-border pt-3 lg:hidden">
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="secondary" size="md" asChild>
                      <Link href="/login" onClick={() => setMobileOpen(false)}>
                        {t("Login", "ಲಾಗಿನ್")}
                      </Link>
                    </Button>
                    <Button variant="primary" size="md" asChild>
                      <Link href="/register" onClick={() => setMobileOpen(false)}>
                        {t("Register", "ನೋಂದಣಿ")}
                      </Link>
                    </Button>
                  </div>
                  <Button variant="outline" size="md" className="w-full" asChild>
                    <Link href="/register/business" onClick={() => setMobileOpen(false)}>
                      <Store className="size-4" />
                      {t("Register Your Business", "ನಿಮ್ಮ ಉದ್ಯಮವನ್ನು ನೋಂದಾಯಿಸಿ")}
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
