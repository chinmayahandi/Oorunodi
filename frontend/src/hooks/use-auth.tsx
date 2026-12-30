"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Session } from "@supabase/supabase-js";

import { clearAdminSessionCache } from "@/components/admin/AdminGuardShell";
import { resetSavedItemsClientCache } from "@/components/public/SaveToggleButton";
import { env } from "@/config/env";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { ApiClientError } from "@/services/api-client";
import {
  fetchAuthMeWithRefresh,
  formatAuthError,
  logoutAccount,
} from "@/services/auth.service";
import { clearTouristNotificationsCache } from "@/services/dashboard.service";
import type { UserProfile } from "@/types/api";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated" | "unconfigured";

interface AuthContextValue {
  status: AuthStatus;
  session: Session | null;
  accessToken: string | null;
  profile: UserProfile | null;
  error: string | null;
  transientError: boolean;
  isSigningOut: boolean;
  refreshProfile: () => Promise<UserProfile | null>;
  setVerifiedAuthState: (nextSession: Session, nextProfile: UserProfile) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function isTransientBackendFailure(err: unknown): boolean {
  if (!(err instanceof ApiClientError)) return false;
  return (
    err.status >= 500 ||
    err.isNetworkError ||
    err.isTimeout ||
    err.code === "DATABASE_UNAVAILABLE" ||
    err.code === "AUTH_PROVIDER_UNAVAILABLE" ||
    err.code === "NETWORK_ERROR" ||
    err.code === "REQUEST_TIMEOUT"
  );
}

function clearRoleScopedCaches() {
  clearTouristNotificationsCache();
  resetSavedItemsClientCache();
  clearAdminSessionCache();
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(
    env.supabaseConfigured ? "loading" : "unconfigured"
  );
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [transientError, setTransientError] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  // Deduplicate simultaneous /api/v1/auth/me calls and cancel stale account resolutions
  const authEpochRef = useRef(0);
  const lastTokenRef = useRef<string | null>(null);
  const activeUserIdRef = useRef<string | null>(null);
  const profileRef = useRef<UserProfile | null>(null);
  const inFlightPromiseRef = useRef<Promise<UserProfile | null> | null>(null);
  const inFlightTokenRef = useRef<string | null>(null);

  const resetLocalSessionState = useCallback(() => {
    authEpochRef.current += 1;
    lastTokenRef.current = null;
    activeUserIdRef.current = null;
    profileRef.current = null;
    inFlightPromiseRef.current = null;
    inFlightTokenRef.current = null;
    clearRoleScopedCaches();
    setSession(null);
    setProfile(null);
    setError(null);
    setTransientError(false);
    setStatus(env.supabaseConfigured ? "unauthenticated" : "unconfigured");
  }, []);

  const setVerifiedAuthState = useCallback((nextSession: Session, nextProfile: UserProfile) => {
    const prevUserId = activeUserIdRef.current;
    if (prevUserId && prevUserId !== nextProfile.id) {
      clearRoleScopedCaches();
    }
    authEpochRef.current += 1;
    lastTokenRef.current = nextSession.access_token;
    activeUserIdRef.current = nextProfile.id;
    profileRef.current = nextProfile;
    inFlightPromiseRef.current = null;
    inFlightTokenRef.current = null;
    setIsSigningOut(false);
    setSession(nextSession);
    setProfile(nextProfile);
    setError(null);
    setTransientError(false);
    setStatus("authenticated");
  }, []);

  const hydrateFromBackend = useCallback(
    async (nextSession: Session | null, force = false): Promise<UserProfile | null> => {
      if (!nextSession?.access_token) {
        resetLocalSessionState();
        return null;
      }

      const nextUserId = nextSession.user?.id ?? null;
      const userSwitched =
        Boolean(activeUserIdRef.current) &&
        Boolean(nextUserId) &&
        activeUserIdRef.current !== nextUserId;

      if (userSwitched) {
        // Never retain previous user's profile, role, or cached client queries across account switches
        authEpochRef.current += 1;
        lastTokenRef.current = null;
        profileRef.current = null;
        inFlightPromiseRef.current = null;
        inFlightTokenRef.current = null;
        clearRoleScopedCaches();
        setProfile(null);
      }

      const token = nextSession.access_token;
      if (!force && !userSwitched && lastTokenRef.current === token && profileRef.current) {
        return profileRef.current;
      }

      if (!force && !userSwitched && inFlightPromiseRef.current && inFlightTokenRef.current === token) {
        return inFlightPromiseRef.current;
      }

      const callEpoch = authEpochRef.current;
      setSession(nextSession);
      if (userSwitched) {
        setStatus("loading");
      }

      const task = (async () => {
        try {
          const { response, accessToken } = await fetchAuthMeWithRefresh(token);
          if (authEpochRef.current !== callEpoch) {
            return null;
          }
          if (accessToken !== token) {
            setSession((prev) => (prev ? { ...prev, access_token: accessToken } : prev));
          }
          lastTokenRef.current = accessToken;
          activeUserIdRef.current = response.data.id;
          profileRef.current = response.data;
          setProfile(response.data);
          setError(null);
          setTransientError(false);
          setStatus("authenticated");
          return response.data;
        } catch (err) {
          if (authEpochRef.current !== callEpoch) {
            return null;
          }
          const formatted = formatAuthError(err);
          const transient = isTransientBackendFailure(err);
          setError(formatted.message);
          setTransientError(transient);

          if (!transient) {
            lastTokenRef.current = null;
            activeUserIdRef.current = null;
            profileRef.current = null;
            setProfile(null);
            setStatus("unauthenticated");
          } else if (profileRef.current && !userSwitched) {
            setStatus("authenticated");
          } else {
            setStatus("unauthenticated");
          }
          return null;
        } finally {
          if (inFlightTokenRef.current === token) {
            inFlightPromiseRef.current = null;
            inFlightTokenRef.current = null;
          }
        }
      })();

      inFlightTokenRef.current = token;
      inFlightPromiseRef.current = task;
      return task;
    },
    [resetLocalSessionState]
  );

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setStatus("unconfigured");
      return;
    }

    let mounted = true;
    const initEpoch = authEpochRef.current;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted || authEpochRef.current !== initEpoch) return;
      if (data.session?.access_token) {
        setStatus("loading");
      }
      void hydrateFromBackend(data.session ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      if (event === "SIGNED_OUT" || !nextSession?.access_token) {
        resetLocalSessionState();
        return;
      }
      setIsSigningOut(false);
      if (
        (event === "INITIAL_SESSION" || event === "SIGNED_IN") &&
        (lastTokenRef.current === nextSession.access_token ||
          inFlightTokenRef.current === nextSession.access_token)
      ) {
        return;
      }
      void hydrateFromBackend(nextSession);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [hydrateFromBackend, resetLocalSessionState]);

  const refreshProfile = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    return hydrateFromBackend(data.session ?? null, true);
  }, [hydrateFromBackend]);

  const signOut = useCallback(async () => {
    setIsSigningOut(true);
    resetLocalSessionState();
    try {
      await logoutAccount();
    } finally {
      window.setTimeout(() => {
        setIsSigningOut(false);
      }, 250);
    }
  }, [resetLocalSessionState]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      accessToken: session?.access_token ?? null,
      profile,
      error,
      transientError,
      isSigningOut,
      refreshProfile,
      setVerifiedAuthState,
      signOut,
    }),
    [
      status,
      session,
      profile,
      error,
      transientError,
      isSigningOut,
      refreshProfile,
      setVerifiedAuthState,
      signOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return ctx;
}
