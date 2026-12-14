"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Heart, Home, Luggage, User } from "lucide-react";

import { useAuth } from "@/hooks/use-auth";
import { resolveDashboardRoute, resolvePrimaryRole } from "@/lib/auth-validation";
import { cn } from "@/lib/utils";

export function MobileBottomNav() {
  const pathname = usePathname();
  const { status, profile } = useAuth();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return;
    const viewport = window.visualViewport;
    const handleResize = () => {
      // Hide fixed bottom navigation when an on-screen mobile keyboard shrinks viewport height
      const heightDiff = window.innerHeight - viewport.height;
      setKeyboardOpen(heightDiff > 140);
    };
    viewport.addEventListener("resize", handleResize);
    return () => viewport.removeEventListener("resize", handleResize);
  }, []);

  if (keyboardOpen) {
    return null;
  }

  // Never render the tourist/public mobile bottom bar inside Admin or Business Owner portals
  if (pathname.startsWith("/admin") || pathname.startsWith("/business")) {
    return null;
  }

  const isAuthenticated = status === "authenticated" && Boolean(profile);
  const primaryRole = profile ? resolvePrimaryRole(profile.roles) : null;
  const isTourist = isAuthenticated && primaryRole === "tourist";

  const tripsHref = isTourist
    ? "/tourist/bookings"
    : `/login?next=${encodeURIComponent("/tourist/bookings")}`;
  const savedHref = isTourist
    ? "/tourist/saved"
    : `/login?next=${encodeURIComponent("/tourist/saved")}`;
  const accountHref =
    isAuthenticated && profile
      ? resolveDashboardRoute(profile.roles)
      : `/login?next=${encodeURIComponent("/tourist")}`;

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
      active: pathname.startsWith("/tourist/bookings"),
    },
    {
      id: "saved",
      label: "Saved",
      href: savedHref,
      icon: Heart,
      active: pathname.startsWith("/tourist/saved"),
    },
    {
      id: "account",
      label: "Account",
      href: accountHref,
      icon: User,
      active:
        pathname === "/tourist" ||
        pathname.startsWith("/tourist/profile") ||
        pathname.startsWith("/tourist/payments") ||
        pathname.startsWith("/tourist/notifications") ||
        pathname.startsWith("/tourist/settings") ||
        pathname.startsWith("/login") ||
        pathname.startsWith("/register"),
    },
  ] as const;

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E2E8F0] bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(15,23,42,0.06)] backdrop-blur-md lg:hidden"
    >
      <div className="grid w-full grid-cols-5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={cn(
                "flex min-h-[54px] min-w-[44px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium transition-colors",
                item.active
                  ? "font-semibold text-[#126B45]"
                  : "text-[#64748B] hover:text-[#172B24]"
              )}
            >
              <Icon
                className={cn(
                  "size-5 shrink-0",
                  item.active ? "stroke-[2.25] text-[#126B45]" : "text-[#64748B]"
                )}
                aria-hidden="true"
              />
              <span className="max-w-full truncate leading-tight">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
