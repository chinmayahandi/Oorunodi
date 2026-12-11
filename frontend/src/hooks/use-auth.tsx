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

import { env } from "@/config/env";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  fetchAuthMeWithRefresh,
  formatAuthError,
  logoutAccount,
  triggerWelcomeEmail,
} from "@/services/auth.service";
import type { UserProfile } from "@/types/api";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated" | "unconfigured";

interface AuthContextValue {
  status: AuthStatus;
  session: Session | null;
  accessToken: string | null;
  profile: UserProfile | null;
  error: string | null;
  refreshProfile: () => Promise<UserProfile | null>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(
    env.supabaseConfigured ? "loading" : "unconfigured"
  );
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Deduplicate simultaneous /api/v1/auth/me calls for the same access token
  const lastTokenRef = useRef<string | null>(null);
  const profileRef = useRef<UserProfile | null>(null);
  const inFlightPromiseRef = useRef<Promise<UserProfile | null> | null>(null);
  const inFlightTokenRef = useRef<string | null>(null);
  const welcomeCheckedUserRef = useRef<string | null>(null);

  const hydrateFromBackend = useCallback(
    async (nextSession: Session | null, force = false): Promise<UserProfile | null> => {
      if (!nextSession?.access_token) {
        lastTokenRef.current = null;
        profileRef.current = null;
        setSession(null);
        setProfile(null);
        setError(null);
        setStatus(env.supabaseConfigured ? "unauthenticated" : "unconfigured");
        return null;
      }

      const token = nextSession.access_token;
      if (!force && lastTokenRef.current === token && profileRef.current) {
        return profileRef.current;
      }

      if (inFlightPromiseRef.current && inFlightTokenRef.current === token) {
        return inFlightPromiseRef.current;
      }

      setSession(nextSession);
      const task = (async () => {
        try {
          const { response, accessToken } = await fetchAuthMeWithRefresh(token);
          if (accessToken !== token) {
            setSession((prev) => (prev ? { ...prev, access_token: accessToken } : prev));
          }
          lastTokenRef.current = accessToken;
          profileRef.current = response.data;
          setProfile(response.data);
          setError(null);
          setStatus("authenticated");
          if (
            response.data.account_status === "active" &&
            !response.data.roles.includes("admin") &&
            welcomeCheckedUserRef.current !== response.data.id
          ) {
            welcomeCheckedUserRef.current = response.data.id;
            void triggerWelcomeEmail(accessToken);
          }
          return response.data;
        } catch (err) {
          lastTokenRef.current = null;
          profileRef.current = null;
          const formatted = formatAuthError(err);
          setProfile(null);
          setError(formatted.message);
          setStatus("unauthenticated");
          return null;
        } finally {
          inFlightPromiseRef.current = null;
          inFlightTokenRef.current = null;
        }
      })();

      inFlightTokenRef.current = token;
      inFlightPromiseRef.current = task;
      return task;
    },
    []
  );

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setStatus("unconfigured");
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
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
        lastTokenRef.current = null;
        setSession(null);
        setProfile(null);
        setError(null);
        setStatus("unauthenticated");
        return;
      }
      if (event === "INITIAL_SESSION" && lastTokenRef.current === nextSession.access_token) {
        return;
      }
      void hydrateFromBackend(nextSession);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [hydrateFromBackend]);

  const refreshProfile = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    return hydrateFromBackend(data.session ?? null, true);
  }, [hydrateFromBackend]);

  const signOut = useCallback(async () => {
    lastTokenRef.current = null;
    profileRef.current = null;
    await logoutAccount();
    setSession(null);
    setProfile(null);
    setError(null);
    setStatus(env.supabaseConfigured ? "unauthenticated" : "unconfigured");
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      accessToken: session?.access_token ?? null,
      profile,
      error,
      refreshProfile,
      signOut,
    }),
    [status, session, profile, error, refreshProfile, signOut]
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
