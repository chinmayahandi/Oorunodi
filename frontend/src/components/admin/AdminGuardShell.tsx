"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { ErrorState } from "@/components/common/ErrorState";
import { LoadingScreen } from "@/components/common/LoadingScreen";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { useAuth } from "@/hooks/use-auth";
import { resolvePrimaryRole } from "@/lib/auth-validation";
import { checkAdminAccess } from "@/services/auth.service";
import type { AdminAccessSummary } from "@/types/api";
import type { BreadcrumbEntry } from "@/types/navigation";

export interface AdminSessionContextValue {
  accessToken: string;
  adminSummary: AdminAccessSummary;
}

const verifiedAdminSummaryCache = new Map<string, AdminAccessSummary>();
const inflightAdminCheckCache = new Map<string, Promise<AdminAccessSummary>>();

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
  const { status, session, profile, accessToken, error, transientError, refreshProfile } = useAuth();
  const [adminSummary, setAdminSummary] = useState<AdminAccessSummary | null>(() =>
    accessToken ? verifiedAdminSummaryCache.get(accessToken) ?? null : null
  );
  const [verifying, setVerifying] = useState(() =>
    Boolean(accessToken && verifiedAdminSummaryCache.has(accessToken)) ? false : true
  );

  useEffect(() => {
    let active = true;
    if (status === "unauthenticated" || status === "unconfigured") {
      if (transientError && session) {
        return;
      }
      verifiedAdminSummaryCache.clear();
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
          setAdminSummary(summary);
          setVerifying(false);
        })
        .catch(() => {
          if (active) router.replace("/admin/login?mfa=required");
        });
    }
    return () => {
      active = false;
    };
  }, [status, session, profile, accessToken, transientError, router]);

  if (transientError && session && !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAF9] p-4">
        <div className="w-full max-w-md">
          <ErrorState
            title="Unable to verify administrator session"
            message={error ?? "Temporary connection issue reaching the OoruNodi server."}
            isConnectionError
            onRetry={() => void refreshProfile()}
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
