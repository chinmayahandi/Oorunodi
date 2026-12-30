"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

import { BusinessPortalShell } from "@/components/business/BusinessPortalShell";
import { ErrorState } from "@/components/common/ErrorState";
import { LoadingScreen } from "@/components/common/LoadingScreen";
import { useAuth } from "@/hooks/use-auth";
import { resolvePrimaryRole } from "@/lib/auth-validation";
import type { UserProfile } from "@/types/api";
import type { BreadcrumbEntry } from "@/types/navigation";

export interface BusinessSessionContextValue {
  accessToken: string;
  profile: UserProfile;
  refreshProfile: () => Promise<UserProfile | null>;
}

export function BusinessGuardShell({
  breadcrumbs,
  unreadCount = 0,
  headerActions,
  children,
}: {
  breadcrumbs: readonly BreadcrumbEntry[];
  unreadCount?: number;
  headerActions?: React.ReactNode;
  children: (ctx: BusinessSessionContextValue) => React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { status, session, profile, accessToken, error, transientError, isSigningOut, refreshProfile } =
    useAuth();

  useEffect(() => {
    if (isSigningOut) return;
    if (status === "unauthenticated" || status === "unconfigured") {
      if (transientError && session) {
        return;
      }
      const nextTarget = pathname?.startsWith("/business") ? pathname : "/business";
      router.replace(`/login?reason=auth_required&next=${encodeURIComponent(nextTarget)}`);
      return;
    }
    if (status === "authenticated" && profile) {
      const primary = resolvePrimaryRole(profile.roles);
      if (!primary) {
        router.replace("/unauthorized?reason=missing_role");
        return;
      }
      if (primary === "admin") {
        router.replace("/admin");
        return;
      }
      if (!profile.roles.includes("business_owner")) {
        router.replace("/unauthorized");
      }
    }
  }, [status, session, profile, transientError, isSigningOut, router, pathname]);

  if (transientError && session && !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF7F0] p-4">
        <div className="w-full max-w-md">
          <ErrorState
            title="Unable to verify your session"
            message={error ?? "Temporary connection issue reaching the OoruNodi server."}
            isConnectionError
            onRetry={() => void refreshProfile()}
            retryLabel="Retry connection"
          />
        </div>
      </div>
    );
  }

  if (
    status === "loading" ||
    !profile ||
    !accessToken ||
    !profile.roles.includes("business_owner") ||
    profile.roles.includes("admin")
  ) {
    return <LoadingScreen fullHeight label="Loading business portal..." />;
  }

  return (
    <BusinessPortalShell
      breadcrumbs={breadcrumbs}
      unreadCount={unreadCount}
      headerActions={headerActions}
    >
      {children({ accessToken, profile, refreshProfile })}
    </BusinessPortalShell>
  );
}
