import type { DashboardRole } from "@/types/navigation";

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: "Too weak" | "Weak" | "Fair" | "Good" | "Strong";
  hasMinLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasDigit: boolean;
  hasSpecial: boolean;
  isValid: boolean;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_PATTERN = /^\+?[0-9]{10,15}$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim());
}

export function isValidPhone(phone: string, required = false): boolean {
  const normalized = phone.trim().replace(/[\s-]/g, "");
  if (!normalized) return !required;
  return PHONE_PATTERN.test(normalized);
}

export function normalizePhone(phone: string): string | undefined {
  const normalized = phone.trim().replace(/[\s-]/g, "");
  return normalized || undefined;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const hasMinLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasDigit = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);

  const checks = [hasMinLength, hasUppercase, hasLowercase, hasDigit, hasSpecial];
  const passedCount = checks.filter(Boolean).length;

  let score: PasswordStrengthResult["score"] = 0;
  if (passedCount <= 1) score = 0;
  else if (passedCount === 2) score = 1;
  else if (passedCount === 3) score = 2;
  else if (passedCount === 4) score = 3;
  else score = 4;

  const labels: Record<PasswordStrengthResult["score"], PasswordStrengthResult["label"]> = {
    0: "Too weak",
    1: "Weak",
    2: "Fair",
    3: "Good",
    4: "Strong",
  };

  return {
    score,
    label: labels[score],
    hasMinLength,
    hasUppercase,
    hasLowercase,
    hasDigit,
    hasSpecial,
    isValid: hasMinLength && hasUppercase && hasLowercase && hasDigit,
  };
}

/**
 * Prevent open redirect attacks by accepting only same-origin relative paths.
 */
export function sanitizeRedirectPath(rawPath: string | null | undefined, fallback = "/"): string {
  if (!rawPath) return fallback;
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  if (/^\/[a-zA-Z]+:/i.test(trimmed) || trimmed.toLowerCase().includes("http")) {
    return fallback;
  }
  return trimmed;
}

export function resolvePrimaryRole(roles: readonly string[]): DashboardRole | null {
  if (roles.includes("admin")) return "admin";
  if (roles.includes("business_owner")) return "business";
  if (roles.includes("tourist")) return "tourist";
  return null;
}

export function resolveDashboardRoute(
  roles: readonly string[]
): `/${DashboardRole}` | "/unauthorized" {
  const primary = resolvePrimaryRole(roles);
  return primary ? `/${primary}` : "/unauthorized";
}

/**
 * Resolve post-login destination strictly from backend-verified database roles.
 * Tourist signs in -> public homepage '/' (or restores protected booking/service action).
 * Business Owner -> '/business' dashboard.
 * Administrator -> '/admin/login?mfa=pending' (or '/admin' when MFA is verified).
 */
export function resolvePostLoginRoute(
  roles: readonly string[],
  requestedNext?: string | null
): string {
  const primary = resolvePrimaryRole(roles);
  if (!primary) return "/unauthorized?reason=missing_role";

  if (primary === "admin") {
    return "/admin/login?mfa=pending";
  }

  const safeNext = sanitizeRedirectPath(requestedNext, "");
  if (primary === "business") {
    if (safeNext.startsWith("/business")) return safeNext;
    return "/business";
  }

  // Tourist: restore protected booking/service/tourist-subpages safely, otherwise land on homepage '/'
  if (
    safeNext.startsWith("/services/") ||
    safeNext.startsWith("/trip-planner") ||
    safeNext.startsWith("/tourist/")
  ) {
    return safeNext;
  }
  return "/";
}
