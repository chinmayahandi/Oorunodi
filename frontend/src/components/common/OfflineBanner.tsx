"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ServerCrash, WifiOff } from "lucide-react";

import { STANDARD_ERROR_MESSAGES } from "@/lib/error-handler";
import {
  resetConnectivityState,
  subscribeConnectivityStatus,
  type ConnectivitySnapshot,
} from "@/services/api-client";
import { fetchBackendHealth } from "@/services/health.service";

export function OfflineBanner() {
  const [browserOffline, setBrowserOffline] = useState(false);
  const [apiConnectivity, setApiConnectivity] = useState<ConnectivitySnapshot>({
    connectionIssue: false,
    isOffline: false,
  });
  const [checking, setChecking] = useState(false);

  const verifyConnectivity = useCallback(async () => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setBrowserOffline(true);
      return;
    }
    setChecking(true);
    try {
      await fetchBackendHealth();
      setBrowserOffline(false);
      resetConnectivityState();
    } catch {
      setBrowserOffline(typeof navigator !== "undefined" && navigator.onLine === false);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    setBrowserOffline(typeof navigator !== "undefined" && navigator.onLine === false);

    const handleOffline = () => {
      setBrowserOffline(true);
    };
    const handleOnline = () => {
      setBrowserOffline(false);
      void verifyConnectivity();
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    const unsub = subscribeConnectivityStatus(setApiConnectivity);

    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      unsub();
    };
  }, [verifyConnectivity]);

  const showOffline = browserOffline || apiConnectivity.isOffline;
  const showServerWarning = !showOffline && apiConnectivity.connectionIssue;

  if (!showOffline && !showServerWarning) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="oon-fade-in sticky top-0 z-40 border-b border-amber-300 bg-amber-50 px-4 py-2 text-amber-950 shadow-2xs"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-medium">
          {showOffline ? (
            <WifiOff className="size-4 shrink-0 text-amber-800" />
          ) : (
            <ServerCrash className="size-4 shrink-0 text-amber-800" />
          )}
          <span>
            {showOffline
              ? STANDARD_ERROR_MESSAGES.offline
              : STANDARD_ERROR_MESSAGES.serverUnavailable}
          </span>
        </div>

        <button
          type="button"
          disabled={checking}
          onClick={() => void verifyConnectivity()}
          className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-950 transition hover:bg-amber-100 disabled:opacity-50"
        >
          <RefreshCw className={`size-3 ${checking ? "animate-spin" : ""}`} />
          {checking ? "Checking..." : "Try Again"}
        </button>
      </div>
    </div>
  );
}
