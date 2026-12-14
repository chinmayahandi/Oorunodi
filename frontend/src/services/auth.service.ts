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
          "Temporary connection reset while contacting the authentication service. Please try again.",
          "AUTH_NETWORK_RESET"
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
          "Temporary connection reset while contacting the authentication service. Please try again.",
          "AUTH_NETWORK_RESET"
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

export async function logoutAccount(): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new AuthServiceError(error.message, error.code ?? "LOGOUT_FAILED");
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

export function formatAuthError(err: unknown): { message: string; needsVerification: boolean } {
  if (err instanceof ApiClientError) {
    switch (err.code) {
      case "TOKEN_EXPIRED":
        return { message: "Your session has expired. Please sign in again.", needsVerification: false };
      case "INVALID_TOKEN":
      case "TOKEN_CLOCK_SKEW":
      case "INVALID_TOKEN_ALGORITHM":
      case "UNAUTHENTICATED":
        return {
          message: "Your authentication session could not be verified. Please sign in again.",
          needsVerification: false,
        };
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
        return { message: err.message, needsVerification: false };
      case "AUTH_PROVIDER_UNAVAILABLE":
      case "DATABASE_UNAVAILABLE":
      case "NETWORK_ERROR":
      case "REQUEST_TIMEOUT":
        return {
          message:
            "Unable to reach the OoruNodi server right now. If the backend is waking up, please wait a few seconds and retry.",
          needsVerification: false,
        };
      default:
        return { message: err.message, needsVerification: false };
    }
  }

  const rawMsg = err instanceof Error ? err.message : "Authentication failed. Please try again.";
  const lower = rawMsg.toLowerCase();

  if (lower.includes("invalid login credentials")) {
    return { message: "Incorrect email address or password.", needsVerification: false };
  }
  if (lower.includes("email not confirmed") || lower.includes("confirm")) {
    return {
      message: "Email verification is required before signing in.",
      needsVerification: true,
    };
  }
  if (
    lower.includes("failed to fetch") ||
    lower.includes("connection reset") ||
    lower.includes("network")
  ) {
    return {
      message:
        "Temporary network reset reaching authentication. Please wait a few seconds and try again.",
      needsVerification: false,
    };
  }
  return { message: rawMsg, needsVerification: false };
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
