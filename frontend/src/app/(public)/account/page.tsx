"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronRight,
  Heart,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Luggage,
  Receipt,
  Settings,
  Store,
  User,
} from "lucide-react";

import { Container } from "@/components/common/Container";
import { LoadingScreen } from "@/components/common/LoadingScreen";
import { useAuth } from "@/hooks/use-auth";
import { resolvePrimaryRole } from "@/lib/auth-validation";

function getInitials(name: string | undefined): string {
  if (!name) return "ON";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export default function AccountMenuPage() {
  const router = useRouter();
  const { status, profile, isSigningOut, signOut } = useAuth();

  useEffect(() => {
    if (isSigningOut) return;
    if (status === "unauthenticated" || status === "unconfigured") {
      router.replace("/login?reason=auth_required");
    }
  }, [status, isSigningOut, router]);

  if (status === "loading" || !profile) {
    return <LoadingScreen fullHeight label="Loading account menu..." />;
  }

  const primaryRole = resolvePrimaryRole(profile.roles);
  const isTourist = profile.roles.includes("tourist") && primaryRole === "tourist";
  const isBusinessOwner = profile.roles.includes("business_owner");

  const touristItems = [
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

  const partnerOrAdminItems =
    primaryRole === "admin"
      ? [
          { label: "Admin Console", href: "/admin", icon: LayoutDashboard },
          { label: "Help & Support", href: "/contact", icon: HelpCircle },
        ]
      : [
          { label: "Business Portal", href: "/business", icon: Store },
          { label: "Account Settings", href: "/business/profile", icon: Settings },
          { label: "Help & Support", href: "/contact", icon: HelpCircle },
        ];

  const menuItems = isTourist ? touristItems : partnerOrAdminItems;

  const handleSignOut = async () => {
    await signOut();
    router.replace("/");
    router.refresh();
  };

  return (
    <div className="min-h-full bg-[#FAF7F0] py-6 sm:py-10">
      <Container size="narrow">
        <div className="oon-fade-up mx-auto max-w-lg space-y-4">
          {/* Verified Profile Summary */}
          <div className="flex items-center gap-3.5 rounded-2xl border border-[#E7E2D8] bg-white p-4 shadow-2xs sm:p-5">
            <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#E7E2D8] bg-[#EEF5F1] text-base font-bold text-[#0E5B37]">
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
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-brand-serif text-xl font-bold text-[#0F4C2E]">
                {profile.full_name}
              </h1>
              <p className="truncate text-xs text-[#5F6F66]">{profile.email}</p>
            </div>
          </div>

          {/* Account Menu Options */}
          <nav
            aria-label="Account menu"
            className="divide-y divide-[#F0ECE2] overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-2xs"
          >
            {menuItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className="flex min-h-[52px] items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-[#172B24] transition-colors hover:bg-[#FAF7F0]"
                >
                  <span className="flex items-center gap-3">
                    <Icon className="size-4 text-[#0E5B37]" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  <ChevronRight className="size-4 text-[#8C968F]" aria-hidden="true" />
                </Link>
              );
            })}

            <button
              type="button"
              onClick={handleSignOut}
              className="flex min-h-[52px] w-full cursor-pointer items-center gap-3 px-4 py-3 text-left text-sm font-semibold text-[#C62828] transition-colors hover:bg-rose-50"
            >
              <LogOut className="size-4" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </nav>
        </div>
      </Container>
    </div>
  );
}
