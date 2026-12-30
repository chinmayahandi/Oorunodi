"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Home, Luggage, User } from "lucide-react";

import { useAuth } from "@/hooks/use-auth";
import { resolvePrimaryRole } from "@/lib/auth-validation";
import { cn } from "@/lib/utils";

export function MobileBottomNav() {
  const pathname = usePathname();
  const { status, profile } = useAuth();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return;
    const viewport = window.visualViewport;
    const handleResize = () => {
      const heightDiff = window.innerHeight - viewport.height;
      setKeyboardOpen(heightDiff > 140);
    };
    viewport.addEventListener("resize", handleResize);
    return () => viewport.removeEventListener("resize", handleResize);
  }, []);

  if (keyboardOpen) {
    return null;
  }

  // Never render the public mobile bottom bar inside Admin or Business portals, or Service detail/book action bar screens
  if (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/business") ||
    /^\/services\/[^/]+(\/book)?$/.test(pathname)
  ) {
    return null;
  }

  const isAuthenticated = status === "authenticated" && Boolean(profile);
  const primaryRole = profile ? resolvePrimaryRole(profile.roles) : null;

  const tripsHref =
    primaryRole === "business"
      ? "/business/bookings"
      : primaryRole === "admin"
        ? "/admin/finance"
        : primaryRole === "tourist"
          ? "/tourist/bookings"
          : `/login?next=${encodeURIComponent("/tourist/bookings")}`;
  const accountHref = isAuthenticated ? "/account" : "/login";

  const items = [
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
        pathname.startsWith("/search") ||
        pathname.startsWith("/tourist/explore") ||
        pathname.startsWith("/tourist/services"),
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
      href: accountHref,
      icon: User,
      active:
        pathname === "/account" ||
        pathname === "/tourist" ||
        pathname.startsWith("/tourist/profile") ||
        pathname.startsWith("/tourist/payments") ||
        pathname.startsWith("/tourist/notifications") ||
        pathname.startsWith("/tourist/settings") ||
        pathname.startsWith("/tourist/saved") ||
        pathname.startsWith("/login") ||
        pathname.startsWith("/register"),
    },
  ] as const;

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E7E2D8] bg-[#FAF7F0]/98 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(15,23,42,0.05)] backdrop-blur-md lg:hidden"
    >
      <div className="grid w-full grid-cols-4">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={cn(
                "relative flex min-h-[56px] min-w-[44px] flex-col items-center justify-center gap-0.5 px-2 py-2 text-[11px] font-medium transition-colors active:scale-95",
                item.active ? "font-semibold text-[#0E5B37]" : "text-[#49574F] hover:text-[#172B24]"
              )}
            >
              <Icon
                className={cn(
                  "size-5 shrink-0 transition-transform duration-150",
                  item.active ? "scale-105 stroke-[2.2] text-[#0E5B37]" : "text-[#49574F]"
                )}
                aria-hidden="true"
              />
              <span className="max-w-full truncate leading-tight">{item.label}</span>
              <span
                aria-hidden="true"
                className={cn(
                  "mt-0.5 h-0.5 w-9 rounded-full transition-all duration-200",
                  item.active ? "scale-x-100 bg-[#0E5B37] opacity-100" : "scale-x-0 bg-transparent opacity-0"
                )}
              />
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
