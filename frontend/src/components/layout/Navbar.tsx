"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, Globe, LayoutDashboard, LogOut, Menu, X } from "lucide-react";

import { OoruNodiBrand } from "@/components/branding/OoruNodiBrand";
import { Container } from "@/components/common/Container";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PUBLIC_NAV_ITEMS } from "@/config/site";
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
  const [servicesOpen, setServicesOpen] = useState(false);
  const [mobileServicesOpen, setMobileServicesOpen] = useState(false);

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
        <div className="flex h-16 items-center justify-between gap-3 sm:h-[72px]">
          <OoruNodiBrand size="md" showKannada />

          {/* Desktop Primary Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 xl:flex"
          >
            {PUBLIC_NAV_ITEMS.map((item) => {
              if (item.hasDropdown) {
                return (
                  <div
                    key={item.id}
                    className="relative"
                    onMouseEnter={() => setServicesOpen(true)}
                    onMouseLeave={() => setServicesOpen(false)}
                  >
                    <button
                      type="button"
                      aria-expanded={servicesOpen}
                      aria-haspopup="true"
                      onClick={() => setServicesOpen((prev) => !prev)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-2 text-sm font-semibold text-ink transition-colors hover:bg-secondary hover:text-deep-green"
                    >
                      <span>{locale === "kn" ? item.labelKn : item.label}</span>
                      <ChevronDown
                        className={cn(
                          "size-3.5 transition-transform duration-150",
                          servicesOpen && "rotate-180"
                        )}
                      />
                    </button>

                    {servicesOpen && (
                      <div
                        role="menu"
                        aria-label="Tourism service categories"
                        className="absolute top-full left-0 z-50 mt-1.5 w-[540px] rounded-2xl border border-border bg-white p-3 shadow-xl"
                      >
                        <div className="mb-2 flex items-center justify-between px-2">
                          <span className="text-xs font-bold tracking-wide text-secondary-ink uppercase">
                            {t("Karnataka Tourism Services", "ಕರ್ನಾಟಕ ಪ್ರವಾಸಿ ಸೇವೆಗಳು")}
                          </span>
                          <Badge variant="forest">8 Categories</Badge>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {SERVICE_CATEGORIES.map((category) => (
                            <Link
                              key={category.id}
                              href={category.href}
                              role="menuitem"
                              onClick={() => setServicesOpen(false)}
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

              const isActive = item.href === "/" ? pathname === "/" : pathname === item.href;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={cn(
                    "rounded-xl px-3 py-2 text-sm font-semibold whitespace-nowrap transition-colors",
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

          {/* Desktop Right Actions */}
          <div className="hidden items-center gap-2 lg:flex">
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleLocale}
              aria-label="Switch language between English and Kannada"
              className="gap-1.5"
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
              size="sm"
              onClick={toggleLocale}
              aria-label="Switch language between English and Kannada"
              className="px-2.5 lg:hidden"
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
          <div
            id="mobile-nav-menu"
            className="border-t border-border py-4 xl:hidden"
          >
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              {PUBLIC_NAV_ITEMS.map((item) => {
                if (item.hasDropdown) {
                  return (
                    <div key={item.id} className="rounded-xl border border-border/70 bg-white/80">
                      <button
                        type="button"
                        onClick={() => setMobileServicesOpen((prev) => !prev)}
                        aria-expanded={mobileServicesOpen}
                        className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-sm font-semibold text-ink"
                      >
                        <span>{locale === "kn" ? item.labelKn : item.label}</span>
                        <ChevronDown
                          className={cn(
                            "size-4 text-secondary-ink transition-transform",
                            mobileServicesOpen && "rotate-180"
                          )}
                        />
                      </button>
                      {mobileServicesOpen && (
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
                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3 lg:hidden">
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
              )}
            </nav>
          </div>
        )}
      </Container>
    </header>
  );
}
