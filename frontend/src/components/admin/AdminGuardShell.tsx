"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { ErrorState } from "@/components/common/ErrorState";
import { LoadingScreen } from "@/components/common/LoadingScreen";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { useAuth } from "@/hooks/use-auth";
import { resolvePrimaryRole } from "@/lib/auth-validation";
import { ApiClientError } from "@/services/api-client";
import { checkAdminAccess } from "@/services/auth.service";
import type { AdminAccessSummary } from "@/types/api";
import type { BreadcrumbEntry } from "@/types/navigation";

export interface AdminSessionContextValue {
  accessToken: string;
  adminSummary: AdminAccessSummary;
}

const verifiedAdminSummaryCache = new Map<string, AdminAccessSummary>();
const inflightAdminCheckCache = new Map<string, Promise<AdminAccessSummary>>();

export function clearAdminSessionCache(): void {
  verifiedAdminSummaryCache.clear();
  inflightAdminCheckCache.clear();
}

async function verifyAdminSessionCached(accessToken: string): Promise<AdminAccessSummary> {
  const cached = verifiedAdminSummaryCache.get(accessToken);
  if (cached) return cached;

  const inflight = inflightAdminCheckCache.get(accessToken);
  if (inflight) return inflight;

  const req = checkAdminAccess(accessToken)
    .then((res) => {
      verifiedAdminSummaryCache.set(accessToken, res.data);
      return res.data;
    })
    .finally(() => {
      inflightAdminCheckCache.delete(accessToken);
    });
  inflightAdminCheckCache.set(accessToken, req);
  return req;
}

export function AdminGuardShell({
  breadcrumbs,
  headerActions,
  children,
}: {
  breadcrumbs: readonly BreadcrumbEntry[];
  headerActions?: React.ReactNode;
  children: (ctx: AdminSessionContextValue) => React.ReactNode;
}) {
  const router = useRouter();
  const {
    status,
    session,
    profile,
    accessToken,
    error,
    transientError,
    isSigningOut,
    refreshProfile,
  } = useAuth();
  const [adminSummary, setAdminSummary] = useState<AdminAccessSummary | null>(() =>
    accessToken ? verifiedAdminSummaryCache.get(accessToken) ?? null : null
  );
  const [verifying, setVerifying] = useState(() =>
    Boolean(accessToken && verifiedAdminSummaryCache.has(accessToken)) ? false : true
  );
  const [adminCheckTransientError, setAdminCheckTransientError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (isSigningOut) {
      return () => {
        active = false;
      };
    }
    if (status === "unauthenticated" || status === "unconfigured") {
      if (transientError && session) {
        return;
      }
      clearAdminSessionCache();
      router.replace("/admin/login");
      return;
    }
    if (status === "authenticated" && profile) {
      const primary = resolvePrimaryRole(profile.roles);
      if (!primary) {
        router.replace("/unauthorized?reason=missing_role");
        return;
      }
      if (!profile.roles.includes("admin")) {
        router.replace("/unauthorized");
        return;
      }
      if (!accessToken) {
        router.replace("/admin/login");
        return;
      }
      const cached = verifiedAdminSummaryCache.get(accessToken);
      if (cached) {
        setAdminSummary(cached);
        setVerifying(false);
        return;
      }
      verifyAdminSessionCached(accessToken)
        .then((summary) => {
          if (!active) return;
          setAdminCheckTransientError(null);
          setAdminSummary(summary);
          setVerifying(false);
        })
        .catch((err) => {
          if (!active) return;
          if (
            err instanceof ApiClientError &&
            (err.status >= 500 || err.isNetworkError || err.isTimeout)
          ) {
            setAdminCheckTransientError(err.message);
            setVerifying(false);
            return;
          }
          router.replace("/admin/login?mfa=required");
        });
    }
    return () => {
      active = false;
    };
  }, [status, session, profile, accessToken, transientError, isSigningOut, router]);

  if ((transientError && session && !profile) || adminCheckTransientError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAF9] p-4">
        <div className="w-full max-w-md">
          <ErrorState
            title="Unable to verify administrator session"
            message={
              adminCheckTransientError ??
              error ??
              "OoruNodi is temporarily unavailable. Please try again shortly."
            }
            isConnectionError
            onRetry={() => {
              setAdminCheckTransientError(null);
              if (accessToken) verifiedAdminSummaryCache.delete(accessToken);
              void refreshProfile();
            }}
            retryLabel="Retry verification"
          />
        </div>
      </div>
    );
  }

  if (status === "loading" || verifying || !adminSummary || !accessToken) {
    return <LoadingScreen fullHeight label="Verifying administrator session..." />;
  }

  return (
    <DashboardShell role="admin" breadcrumbs={breadcrumbs} headerActions={headerActions}>
      {children({ accessToken, adminSummary })}
    </DashboardShell>
  );
}
