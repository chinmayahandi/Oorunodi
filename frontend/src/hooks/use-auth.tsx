"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";

import { env } from "@/config/env";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { fetchAuthMe, logoutAccount } from "@/services/auth.service";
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

  const hydrateFromBackend = useCallback(async (nextSession: Session | null) => {
    if (!nextSession?.access_token) {
      setSession(null);
      setProfile(null);
      setError(null);
      setStatus(env.supabaseConfigured ? "unauthenticated" : "unconfigured");
      return null;
    }

    setSession(nextSession);
    try {
      const res = await fetchAuthMe(nextSession.access_token);
      setProfile(res.data);
      setError(null);
      setStatus("authenticated");
      return res.data;
    } catch (err) {
      setProfile(null);
      setError(err instanceof Error ? err.message : "Could not verify account session.");
      setStatus("unauthenticated");
      return null;
    }
  }, []);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setStatus("unconfigured");
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      void hydrateFromBackend(data.session ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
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
    return hydrateFromBackend(data.session ?? null);
  }, [hydrateFromBackend]);

  const signOut = useCallback(async () => {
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
