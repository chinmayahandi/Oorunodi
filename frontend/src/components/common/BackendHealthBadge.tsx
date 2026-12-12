"use client";

import { Activity, CheckCircle2, RefreshCw, ServerCrash } from "lucide-react";

import { ErrorState } from "@/components/common/ErrorState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { env } from "@/config/env";
import { useBackendHealth } from "@/hooks/use-backend-health";
import { formatUptime } from "@/lib/utils";

function IntegrationPill({
  label,
  state,
}: {
  label: string;
  state: "not_configured" | "connected" | "unreachable" | undefined;
}) {
  if (state === "connected") {
    return <Badge variant="forest">{label}: Connected</Badge>;
  }
  if (state === "unreachable") {
    return <Badge variant="cultural">{label}: Unreachable</Badge>;
  }
  return <Badge variant="neutral">{label}: Credentials Pending</Badge>;
}

export function BackendHealthCard() {
  const { status, data, requestId, errorMessage, errorCode, refresh } = useBackendHealth();

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-border/70 bg-muted/40 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-forest/10 text-forest">
            <Activity className="size-4" />
          </div>
          <div>
            <CardTitle className="text-base">FastAPI &amp; Infrastructure Health</CardTitle>
            <p className="text-xs text-secondary-ink">
              Endpoint: <code className="font-mono text-ink">{env.apiUrl}/health</code>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {status === "connected" && data?.status === "healthy" && (
            <Badge variant="forest">
              <CheckCircle2 className="size-3" />
              Healthy
            </Badge>
          )}
          {status === "connected" && data?.status === "degraded" && (
            <Badge variant="sunset">Degraded</Badge>
          )}
          {status === "loading" && <Badge variant="gold">Checking...</Badge>}
          {status === "error" && (
            <Badge variant="cultural">
              <ServerCrash className="size-3" />
              Unreachable
            </Badge>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={refresh}
            disabled={status === "loading"}
            aria-label="Re-check backend health"
          >
            <RefreshCw className={`size-3.5 ${status === "loading" ? "animate-spin" : ""}`} />
            Retry
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-5">
        {status === "loading" && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        )}

        {status === "error" && (
          <ErrorState
            title="Backend API connection unavailable"
            message={
              errorMessage ??
              "Could not reach the OoruNodi backend service right now. Please try again in a few moments."
            }
            code={errorCode}
            isConnectionError
            onRetry={refresh}
          />
        )}

        {status === "connected" && data && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-border bg-cream/60 p-3">
                <p className="text-[11px] font-semibold text-secondary-ink uppercase">Service</p>
                <p className="mt-0.5 text-sm font-bold text-ink">
                  {data.service} v{data.version}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-cream/60 p-3">
                <p className="text-[11px] font-semibold text-secondary-ink uppercase">Environment</p>
                <p className="mt-0.5 text-sm font-bold text-ink capitalize">{data.environment}</p>
              </div>
              <div className="rounded-xl border border-border bg-cream/60 p-3">
                <p className="text-[11px] font-semibold text-secondary-ink uppercase">Uptime</p>
                <p className="mt-0.5 text-sm font-bold text-ink">
                  {formatUptime(data.uptime_seconds)}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-cream/60 p-3">
                <p className="text-[11px] font-semibold text-secondary-ink uppercase">Request ID</p>
                <p className="mt-0.5 truncate font-mono text-xs font-semibold text-ink">
                  {requestId ?? "n/a"}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <IntegrationPill label="Supabase DB" state={data.integration_statuses?.supabase} />
              <IntegrationPill label="Cloudinary" state={data.integration_statuses?.cloudinary} />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
