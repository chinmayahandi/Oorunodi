import {
  classifyAppError,
  isBrowserOffline,
  STANDARD_ERROR_MESSAGES,
} from "@/lib/error-handler";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { ApiClientError, apiClient } from "@/services/api-client";
import type {
  AdminAccessSummary,
  ApiResponse,
  AuthSessionSummary,
  BusinessOnboardingStatus,
  TouristProfile,
  UserProfile,
} from "@/types/api";

export type PublicSignupRole = "tourist" | "business_owner";

export interface RegisterAccountInput {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
  preferredLanguage: "en" | "kn";
  role: PublicSignupRole;
}

export class AuthServiceError extends Error {
  readonly code: string;

  constructor(message: string, code = "AUTH_ERROR") {
    super(message);
    this.name = "AuthServiceError";
    this.code = code;
  }
}

function requireSupabaseClient() {
  const client = getSupabaseBrowserClient();
  if (!client) {
    throw new AuthServiceError(
      "Authentication service is temporarily unavailable. Please try again in a few moments.",
      "SUPABASE_NOT_CONFIGURED"
    );
  }
  return client;
}

export interface RegisterAccountResult {
  userId: string;
  email: string;
  role: PublicSignupRole;
  requiresEmailVerification: boolean;
  verificationEmailStatus: string;
}

export async function registerAccount(input: RegisterAccountInput): Promise<RegisterAccountResult> {
  try {
    const res = await apiClient.post<{
      user_id: string;
      email: string;
      role: PublicSignupRole;
      requires_email_verification: boolean;
      verification_email_status: string;
    }>(
      "/auth/register",
      {
        full_name: input.fullName.trim(),
        email: input.email.trim().toLowerCase(),
        phone: input.phone?.trim() || null,
        password: input.password,
        preferred_language: input.preferredLanguage,
        role: input.role,
        terms_accepted: true,
      },
      { timeoutMs: 30000 }
    );
    return {
      userId: res.data.user_id,
      email: res.data.email,
      role: res.data.role,
      requiresEmailVerification: res.data.requires_email_verification,
      verificationEmailStatus: res.data.verification_email_status,
    };
  } catch (err) {
    if (err instanceof ApiClientError) {
      throw new AuthServiceError(err.message, err.code);
    }
    throw new AuthServiceError(
      "Could not complete registration. Please check your connection and try again.",
      "SIGNUP_FAILED"
    );
  }
}

function isTransientSupabaseNetworkError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = "name" in err ? String((err as { name?: unknown }).name ?? "") : "";
  const msg = "message" in err ? String((err as { message?: unknown }).message ?? "").toLowerCase() : "";
  return (
    name === "AuthRetryableFetchError" ||
    msg.includes("failed to fetch") ||
    msg.includes("network") ||
    msg.includes("connection") ||
    msg.includes("reset") ||
    msg.includes("load failed") ||
    msg.includes("timeout")
  );
}

export async function loginWithPassword(email: string, password: string) {
  const supabase = requireSupabaseClient();
  const normalizedEmail = email.trim().toLowerCase();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (!error) {
        return data;
      }

      if (attempt < 2 && isTransientSupabaseNetworkError(error)) {
        await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
        continue;
      }

      if (isTransientSupabaseNetworkError(error)) {
        throw new AuthServiceError(
          isBrowserOffline()
            ? STANDARD_ERROR_MESSAGES.offline
            : STANDARD_ERROR_MESSAGES.serverUnavailable,
          isBrowserOffline() ? "OFFLINE" : "AUTH_NETWORK_RESET"
        );
      }
      throw new AuthServiceError(error.message, error.code ?? "LOGIN_FAILED");
    } catch (err) {
      if (err instanceof AuthServiceError) {
        throw err;
      }
      if (attempt < 2 && isTransientSupabaseNetworkError(err)) {
        await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
        continue;
      }
      if (isTransientSupabaseNetworkError(err)) {
        throw new AuthServiceError(
          isBrowserOffline()
            ? STANDARD_ERROR_MESSAGES.offline
            : STANDARD_ERROR_MESSAGES.serverUnavailable,
          isBrowserOffline() ? "OFFLINE" : "AUTH_NETWORK_RESET"
        );
      }
      throw new AuthServiceError(
        err instanceof Error ? err.message : "Could not sign in. Please try again.",
        "LOGIN_FAILED"
      );
    }
  }

  throw new AuthServiceError("Could not complete sign in. Please try again.", "LOGIN_FAILED");
}

function clearSupabaseBrowserStorage(): void {
  if (typeof window === "undefined") return;
  try {
    const keysToDelete: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && (k.startsWith("sb-") || k.includes("supabase.auth"))) {
        keysToDelete.push(k);
      }
    }
    keysToDelete.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // ignore storage access issues
  }
  try {
    document.cookie.split(";").forEach((entry) => {
      const cookieName = entry.split("=")[0]?.trim();
      if (cookieName && cookieName.startsWith("sb-")) {
        document.cookie = `${cookieName}=; Path=/; Max-Age=0; SameSite=Lax`;
      }
    });
  } catch {
    // ignore cookie cleanup issues
  }
}

export async function logoutAccount(): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  try {
    if (supabase) {
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    }
  } finally {
    clearSupabaseBrowserStorage();
  }
}

export async function resendVerificationEmail(email: string): Promise<void> {
  try {
    await apiClient.post<{ status: string }>(
      "/auth/resend-verification",
      { email: email.trim().toLowerCase() },
      { timeoutMs: 30000 }
    );
  } catch (err) {
    if (err instanceof ApiClientError) {
      throw new AuthServiceError(err.message, err.code);
    }
    throw new AuthServiceError(
      "Could not resend verification email. Please try again shortly.",
      "RESEND_FAILED"
    );
  }
}

export async function requestPasswordReset(email: string): Promise<void> {
  try {
    await apiClient.post<{ status: string }>(
      "/auth/forgot-password",
      { email: email.trim().toLowerCase() },
      { timeoutMs: 30000 }
    );
  } catch (err) {
    if (err instanceof ApiClientError) {
      throw new AuthServiceError(err.message, err.code);
    }
    throw new AuthServiceError(
      "Could not process password recovery request. Please try again.",
      "RESET_REQUEST_FAILED"
    );
  }
}

export async function updatePasswordAfterRecovery(newPassword: string): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) {
    throw new AuthServiceError(error.message, error.code ?? "PASSWORD_UPDATE_FAILED");
  }
}

export async function getMfaAssuranceLevel() {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) {
    throw new AuthServiceError(error.message, error.code ?? "MFA_AAL_ERROR");
  }
  return data;
}

export async function listVerifiedTotpFactors() {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) {
    throw new AuthServiceError(error.message, error.code ?? "MFA_FACTORS_ERROR");
  }
  return data.totp ?? [];
}

export async function listAllTotpFactors() {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) {
    throw new AuthServiceError(error.message, error.code ?? "MFA_FACTORS_ERROR");
  }
  return data.all?.filter((factor) => factor.factor_type === "totp") ?? data.totp ?? [];
}

export async function unenrollTotpFactor(factorId: string) {
  const supabase = requireSupabaseClient();
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) {
    throw new AuthServiceError(error.message, error.code ?? "MFA_UNENROLL_FAILED");
  }
}

export async function enrollTotpFactor(friendlyName = "OoruNodi Admin Authenticator") {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName,
  });
  if (error) {
    throw new AuthServiceError(error.message, error.code ?? "MFA_ENROLL_FAILED");
  }
  return data;
}

export async function verifyTotpCode(factorId: string, code: string) {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase.auth.mfa.challengeAndVerify({
    factorId,
    code: code.trim(),
  });
  if (error) {
    throw new AuthServiceError(error.message, error.code ?? "MFA_VERIFY_FAILED");
  }
  return data;
}

// FastAPI Verified Backend Endpoints
export function fetchAuthMe(accessToken: string): Promise<ApiResponse<UserProfile>> {
  return apiClient.get<UserProfile>("/auth/me", { accessToken, timeoutMs: 25000, retries: 2 });
}

export async function fetchAuthMeWithRefresh(
  accessToken: string
): Promise<{ response: ApiResponse<UserProfile>; accessToken: string }> {
  try {
    const response = await fetchAuthMe(accessToken);
    return { response, accessToken };
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401 && err.code === "TOKEN_EXPIRED") {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        const { data, error } = await supabase.auth.refreshSession();
        const freshToken = data.session?.access_token;
        if (!error && freshToken && freshToken !== accessToken) {
          const retried = await fetchAuthMe(freshToken);
          return { response: retried, accessToken: freshToken };
        }
      }
    }
    throw err;
  }
}

export function formatLoginAuthError(err: unknown): {
  message: string;
  needsVerification: boolean;
} {
  const base = formatAuthError(err);
  if (base.needsVerification) {
    return base;
  }

  const rawCode =
    err instanceof ApiClientError || err instanceof AuthServiceError
      ? String(err.code || "").toUpperCase()
      : "";
  const rawMsg = err instanceof Error ? err.message.toLowerCase() : base.message.toLowerCase();

  if (
    rawCode === "OFFLINE" ||
    rawCode === "NETWORK_ERROR" ||
    rawCode === "AUTH_NETWORK_RESET" ||
    rawMsg.includes("unable to connect") ||
    rawMsg.includes("internet connection") ||
    rawMsg.includes("you're offline") ||
    rawMsg.includes("failed to fetch")
  ) {
    return {
      message: "Unable to connect. Please check your internet connection.",
      needsVerification: false,
    };
  }

  if (
    rawCode === "INVALID_CREDENTIALS" ||
    rawMsg.includes("invalid login credentials") ||
    rawMsg.includes("incorrect email or password") ||
    rawMsg.includes("invalid email or password")
  ) {
    return {
      message: "Invalid email or password. Please try again.",
      needsVerification: false,
    };
  }

  if (
    rawCode === "PENDING_BUSINESS_APPROVAL" ||
    rawCode === "BUSINESS_VERIFICATION_PENDING" ||
    rawMsg.includes("verification is pending")
  ) {
    return {
      message: "Your business verification is pending.",
      needsVerification: false,
    };
  }

  if (
    rawCode === "TOKEN_EXPIRED" ||
    rawCode === "INVALID_TOKEN" ||
    rawCode === "UNAUTHENTICATED" ||
    rawMsg.includes("session has expired")
  ) {
    return {
      message: "Your session has expired. Please sign in again.",
      needsVerification: false,
    };
  }

  if (
    rawCode === "FORBIDDEN_ROLE" ||
    rawCode === "FORBIDDEN" ||
    rawMsg.includes("permission")
  ) {
    return {
      message: "You do not have permission to access this page.",
      needsVerification: false,
    };
  }

  if (
    err instanceof ApiClientError &&
    err.status >= 500
  ) {
    return {
      message: "Something went wrong. Please try again.",
      needsVerification: false,
    };
  }

  return base;
}

export function formatAuthError(err: unknown): { message: string; needsVerification: boolean } {
  if (err instanceof ApiClientError) {
    switch (err.code) {
      case "TOKEN_EXPIRED":
      case "INVALID_TOKEN":
      case "TOKEN_CLOCK_SKEW":
      case "INVALID_TOKEN_ALGORITHM":
      case "UNAUTHENTICATED":
        return { message: STANDARD_ERROR_MESSAGES.sessionExpired, needsVerification: false };
      case "EMAIL_NOT_VERIFIED":
        return { message: STANDARD_ERROR_MESSAGES.emailNotVerified, needsVerification: true };
      case "ACCOUNT_SUSPENDED":
      case "ACCOUNT_DEACTIVATED":
        return {
          message: "Your account is currently suspended or deactivated. Contact support for assistance.",
          needsVerification: false,
        };
      case "PROFILE_NOT_FOUND":
      case "PROFILE_SETUP_INCOMPLETE":
        return {
          message: "Your account profile setup is incomplete. Please contact support or re-verify your email.",
          needsVerification: false,
        };
      case "FORBIDDEN_ROLE":
      case "MFA_REQUIRED":
        return {
          message: err.message || STANDARD_ERROR_MESSAGES.permissionDenied,
          needsVerification: false,
        };
      case "OFFLINE":
        return { message: STANDARD_ERROR_MESSAGES.offline, needsVerification: false };
      case "REQUEST_TIMEOUT":
        return { message: STANDARD_ERROR_MESSAGES.timeout, needsVerification: false };
      case "AUTH_PROVIDER_UNAVAILABLE":
      case "DATABASE_UNAVAILABLE":
      case "NETWORK_ERROR":
        return {
          message: STANDARD_ERROR_MESSAGES.serverUnavailable,
          needsVerification: false,
        };
      default:
        return {
          message: classifyAppError(err, "auth").message,
          needsVerification: false,
        };
    }
  }

  const classified = classifyAppError(err, "auth");
  return {
    message: classified.message,
    needsVerification: Boolean(classified.needsVerification),
  };
}

export function fetchAuthSession(accessToken: string): Promise<ApiResponse<AuthSessionSummary>> {
  return apiClient.get<AuthSessionSummary>("/auth/session", { accessToken, retries: 1 });
}

export function updateMyProfile(
  accessToken: string,
  payload: Partial<Pick<UserProfile, "full_name" | "phone" | "preferred_language">>
): Promise<ApiResponse<UserProfile>> {
  return apiClient.patch<UserProfile>("/users/me", payload, { accessToken });
}

export function fetchTouristProfile(accessToken: string): Promise<ApiResponse<TouristProfile>> {
  return apiClient.get<TouristProfile>("/tourists/me", { accessToken, retries: 1 });
}

export function updateTouristProfile(
  accessToken: string,
  payload: Partial<{
    home_city: string | null;
    home_state: string | null;
    travel_interests: string[];
    emergency_contact_name: string | null;
    emergency_contact_phone: string | null;
    accessibility_notes: string | null;
  }>
): Promise<ApiResponse<TouristProfile>> {
  return apiClient.patch<TouristProfile>("/tourists/me", payload, { accessToken });
}

export function fetchBusinessOnboardingStatus(
  accessToken: string
): Promise<ApiResponse<BusinessOnboardingStatus>> {
  return apiClient.get<BusinessOnboardingStatus>("/businesses/onboarding-status", {
    accessToken,
    retries: 1,
  });
}

export function checkAdminAccess(accessToken: string): Promise<ApiResponse<AdminAccessSummary>> {
  return apiClient.get<AdminAccessSummary>("/admin/access-check", { accessToken, retries: 1 });
}

export async function triggerWelcomeEmail(accessToken: string): Promise<void> {
  try {
    await apiClient.post<{ status: string }>("/auth/welcome", undefined, { accessToken });
  } catch {
    // Non-blocking: optional welcome delivery never interrupts user sign-in
  }
}

export async function triggerPasswordChangedNotification(accessToken: string): Promise<void> {
  try {
    await apiClient.post<{ status: string }>("/auth/password-changed", undefined, { accessToken });
  } catch {
    // Non-blocking: failure of notification email must never prevent recovery logout
  }
}
