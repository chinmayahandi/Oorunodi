"use client";

import { useCallback, useEffect, useState } from "react";

import { ApiClientError } from "@/services/api-client";
import { fetchBackendHealth } from "@/services/health.service";
import type { HealthStatus } from "@/types/api";

export interface BackendHealthState {
  status: "idle" | "loading" | "connected" | "error";
  data: HealthStatus | null;
  requestId: string | null;
  errorMessage: string | null;
  errorCode: string | null;
  refresh: () => void;
}

export function useBackendHealth(): BackendHealthState {
  const [status, setStatus] = useState<BackendHealthState["status"]>("loading");
  const [data, setData] = useState<HealthStatus | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [trigger, setTrigger] = useState(0);

  const refresh = useCallback(() => {
    setTrigger((count) => count + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    setErrorMessage(null);
    setErrorCode(null);

    fetchBackendHealth(controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setData(res.data);
        setRequestId(res.meta.request_id);
        setStatus("connected");
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiClientError) {
          setErrorMessage(err.message);
          setErrorCode(err.code);
        } else {
          setErrorMessage("Unable to verify backend health status.");
          setErrorCode("HEALTH_CHECK_FAILED");
        }
        setData(null);
        setStatus("error");
      });

    return () => controller.abort();
  }, [trigger]);

  return {
    status,
    data,
    requestId,
    errorMessage,
    errorCode,
    refresh,
  };
}
