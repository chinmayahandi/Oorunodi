export type AppErrorCategory =
  | "offline"
  | "network"
  | "timeout"
  | "server_unavailable"
  | "database_unavailable"
  | "auth_failure"
  | "authorization"
  | "validation"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "payment_failed"
  | "payment_pending"
  | "upload_failed"
  | "unexpected";

export type ErrorContextHint =
  | "general"
  | "auth"
  | "booking"
  | "payment"
  | "upload"
  | "data";

export const STANDARD_ERROR_MESSAGES = {
  offline: "You're offline. Please check your internet connection.",
  timeout: "Your connection is taking longer than expected. Please try again.",
  serverUnavailable: "OoruNodi is temporarily unavailable. Please try again shortly.",
  invalidCredentials: "Incorrect email or password. Please try again.",
  sessionExpired: "Your session has expired. Please sign in again.",
  emailNotVerified: "Please verify your email address to continue.",
  permissionDenied: "You don't have permission to access this page.",
  dataLoadingFailed: "We couldn't load your information. Please try again.",
  paymentFailed: "Your payment could not be completed. Please try again.",
  paymentPending: "We're verifying your payment. Please do not pay again.",
  serviceUnavailable: "This service is unavailable for your selected dates. Please choose another date.",
  uploadFailed: "Unable to upload your file. Please try again.",
  unexpected: "Something went wrong. Please try again.",
} as const;

export interface ClassifiedAppError {
  category: AppErrorCategory;
  title: string;
  message: string;
  code: string;
  status: number;
  requestId?: string;
  isConnectionError: boolean;
  retryable: boolean;
  needsVerification?: boolean;
}

interface ErrorLike {
  status?: number;
  code?: string;
  message?: string;
  requestId?: string;
  isNetworkError?: boolean;
  isTimeout?: boolean;
  name?: string;
}

export function isBrowserOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

function isRawTechnicalMessage(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    !msg.trim() ||
    lower === "forbidden" ||
    lower === "unauthorized" ||
    lower.includes("http 5") ||
    lower.includes("http_5") ||
    lower.includes("fetch failed") ||
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("econnreset") ||
    lower.includes("econnrefused") ||
    lower.includes("supabase") ||
    lower.includes("postgrest") ||
    lower.includes("traceback") ||
    lower.includes("syntaxerror")
  );
}

export function classifyAppError(
  err: unknown,
  context: ErrorContextHint = "general"
): ClassifiedAppError {
  const obj = (typeof err === "object" && err !== null ? err : {}) as ErrorLike;
  const status = typeof obj.status === "number" ? obj.status : 0;
  const code = typeof obj.code === "string" ? obj.code.toUpperCase() : "";
  const rawMessage =
    err instanceof Error ? err.message : typeof obj.message === "string" ? obj.message : "";
  const lowerMsg = rawMessage.toLowerCase();
  const requestId = typeof obj.requestId === "string" ? obj.requestId : undefined;

  // 1. Offline / Network / Timeout (never misclassify 4xx/5xx HTTP status as offline)
  if (obj.isTimeout || code === "REQUEST_TIMEOUT" || obj.name === "AbortError") {
    return {
      category: "timeout",
      title: "Connection is slow",
      message: STANDARD_ERROR_MESSAGES.timeout,
      code: code || "REQUEST_TIMEOUT",
      status,
      requestId,
      isConnectionError: true,
      retryable: true,
    };
  }

  if (
    obj.isNetworkError ||
    code === "NETWORK_ERROR" ||
    code === "AUTH_NETWORK_RESET" ||
    (status === 0 &&
      (lowerMsg.includes("failed to fetch") ||
        lowerMsg.includes("network") ||
        lowerMsg.includes("connection") ||
        lowerMsg.includes("reset")))
  ) {
    if (isBrowserOffline()) {
      return {
        category: "offline",
        title: "You are offline",
        message: STANDARD_ERROR_MESSAGES.offline,
        code: "OFFLINE",
        status: 0,
        requestId,
        isConnectionError: true,
        retryable: true,
      };
    }
    return {
      category: "network",
      title: "Connection interrupted",
      message: STANDARD_ERROR_MESSAGES.serverUnavailable,
      code: code || "NETWORK_ERROR",
      status: 0,
      requestId,
      isConnectionError: true,
      retryable: true,
    };
  }

  // 2. Payment Verification Pending vs Payment Failed
  if (
    code === "PAYMENT_PENDING_VERIFICATION" ||
    code === "PAYMENT_PENDING" ||
    lowerMsg.includes("already completed on existing order") ||
    lowerMsg.includes("verifying your payment")
  ) {
    return {
      category: "payment_pending",
      title: "Payment verification in progress",
      message: STANDARD_ERROR_MESSAGES.paymentPending,
      code: code || "PAYMENT_PENDING_VERIFICATION",
      status: status || 409,
      requestId,
      isConnectionError: false,
      retryable: true,
    };
  }

  if (context === "payment" && status >= 400) {
    return {
      category: "payment_failed",
      title: "Payment could not be completed",
      message:
        rawMessage && !isRawTechnicalMessage(rawMessage) && status < 500
          ? rawMessage
          : STANDARD_ERROR_MESSAGES.paymentFailed,
      code: code || "PAYMENT_FAILED",
      status,
      requestId,
      isConnectionError: false,
      retryable: true,
    };
  }

  // 3. Upload Failures
  if (context === "upload" && status >= 400) {
    return {
      category: "upload_failed",
      title: "File upload failed",
      message:
        rawMessage && !isRawTechnicalMessage(rawMessage) && status < 500
          ? rawMessage
          : STANDARD_ERROR_MESSAGES.uploadFailed,
      code: code || "UPLOAD_FAILED",
      status,
      requestId,
      isConnectionError: false,
      retryable: true,
    };
  }

  // 4. Database / Backend Unavailable (502, 503, 504)
  if (
    code === "DATABASE_UNAVAILABLE" ||
    code === "DATABASE_MIGRATION_PENDING" ||
    code === "SUPABASE_NOT_CONFIGURED"
  ) {
    return {
      category: "database_unavailable",
      title: "Service temporarily unavailable",
      message: STANDARD_ERROR_MESSAGES.serverUnavailable,
      code,
      status: status || 503,
      requestId,
      isConnectionError: false,
      retryable: true,
    };
  }

  if (status === 502 || status === 503 || status === 504 || code === "AUTH_PROVIDER_UNAVAILABLE") {
    return {
      category: "server_unavailable",
      title: "Service temporarily unavailable",
      message: STANDARD_ERROR_MESSAGES.serverUnavailable,
      code: code || `HTTP_${status || 503}`,
      status: status || 503,
      requestId,
      isConnectionError: false,
      retryable: true,
    };
  }

  // 5. Auth & Authorization
  if (
    code === "EMAIL_NOT_VERIFIED" ||
    lowerMsg.includes("email not confirmed") ||
    lowerMsg.includes("verify your email")
  ) {
    return {
      category: "auth_failure",
      title: "Email verification required",
      message: STANDARD_ERROR_MESSAGES.emailNotVerified,
      code: code || "EMAIL_NOT_VERIFIED",
      status: status || 401,
      requestId,
      isConnectionError: false,
      retryable: false,
      needsVerification: true,
    };
  }

  if (
    code === "INVALID_CREDENTIALS" ||
    lowerMsg.includes("invalid login credentials")
  ) {
    return {
      category: "auth_failure",
      title: "Sign-in unsuccessful",
      message: STANDARD_ERROR_MESSAGES.invalidCredentials,
      code: code || "INVALID_CREDENTIALS",
      status: status || 401,
      requestId,
      isConnectionError: false,
      retryable: false,
    };
  }

  if (
    status === 401 ||
    code === "TOKEN_EXPIRED" ||
    code === "INVALID_TOKEN" ||
    code === "TOKEN_CLOCK_SKEW" ||
    code === "INVALID_TOKEN_ALGORITHM" ||
    code === "UNAUTHENTICATED"
  ) {
    return {
      category: "auth_failure",
      title: "Session expired",
      message: STANDARD_ERROR_MESSAGES.sessionExpired,
      code: code || "TOKEN_EXPIRED",
      status: 401,
      requestId,
      isConnectionError: false,
      retryable: false,
    };
  }

  if (status === 403 || code === "FORBIDDEN_ROLE" || code === "FORBIDDEN" || code === "MFA_REQUIRED") {
    return {
      category: "authorization",
      title: "Access restricted",
      message:
        rawMessage && !isRawTechnicalMessage(rawMessage)
          ? rawMessage
          : STANDARD_ERROR_MESSAGES.permissionDenied,
      code: code || "FORBIDDEN",
      status: 403,
      requestId,
      isConnectionError: false,
      retryable: false,
    };
  }

  // 6. Rate Limiting, Conflict, Not Found, Validation
  if (status === 429 || code === "RATE_LIMITED" || code === "AI_QUOTA_EXCEEDED") {
    return {
      category: "rate_limited",
      title: "Please slow down",
      message:
        rawMessage && !isRawTechnicalMessage(rawMessage)
          ? rawMessage
          : "Too many attempts right now. Please wait a moment and try again.",
      code: code || "RATE_LIMITED",
      status: 429,
      requestId,
      isConnectionError: false,
      retryable: true,
    };
  }

  if (status === 404 || code.endsWith("_NOT_FOUND")) {
    return {
      category: "not_found",
      title: "Not found",
      message:
        rawMessage && !isRawTechnicalMessage(rawMessage)
          ? rawMessage
          : "The requested record could not be found.",
      code: code || "NOT_FOUND",
      status: 404,
      requestId,
      isConnectionError: false,
      retryable: false,
    };
  }

  if (
    code === "DATE_BLOCKED" ||
    code === "SERVICE_UNAVAILABLE_FOR_DATE" ||
    code === "INSUFFICIENT_AVAILABILITY" ||
    (context === "booking" && (status === 409 || lowerMsg.includes("unavailable for your selected")))
  ) {
    return {
      category: "conflict",
      title: "Dates unavailable",
      message:
        rawMessage && !isRawTechnicalMessage(rawMessage)
          ? rawMessage
          : STANDARD_ERROR_MESSAGES.serviceUnavailable,
      code: code || "DATE_UNAVAILABLE",
      status: status || 409,
      requestId,
      isConnectionError: false,
      retryable: false,
    };
  }

  if (status === 409) {
    return {
      category: "conflict",
      title: "Conflict",
      message:
        rawMessage && !isRawTechnicalMessage(rawMessage)
          ? rawMessage
          : "This action could not be completed because of a conflicting record.",
      code: code || "CONFLICT",
      status: 409,
      requestId,
      isConnectionError: false,
      retryable: false,
    };
  }

  if (status === 400 || status === 422 || code === "VALIDATION_ERROR") {
    return {
      category: "validation",
      title: "Check your input",
      message:
        rawMessage && !isRawTechnicalMessage(rawMessage)
          ? rawMessage
          : "Please review the highlighted information and try again.",
      code: code || "VALIDATION_ERROR",
      status,
      requestId,
      isConnectionError: false,
      retryable: false,
    };
  }

  if (status >= 500) {
    return {
      category: "unexpected",
      title: "Unable to complete request",
      message:
        context === "data"
          ? STANDARD_ERROR_MESSAGES.dataLoadingFailed
          : STANDARD_ERROR_MESSAGES.unexpected,
      code: code || `HTTP_${status}`,
      status,
      requestId,
      isConnectionError: false,
      retryable: true,
    };
  }

  return {
    category: "unexpected",
    title: "Unable to complete request",
    message:
      rawMessage && !isRawTechnicalMessage(rawMessage)
        ? rawMessage
        : context === "data"
          ? STANDARD_ERROR_MESSAGES.dataLoadingFailed
          : STANDARD_ERROR_MESSAGES.unexpected,
    code: code || "UNEXPECTED_ERROR",
    status,
    requestId,
    isConnectionError: false,
    retryable: true,
  };
}

export function getUserFriendlyErrorMessage(
  err: unknown,
  context: ErrorContextHint = "general"
): string {
  return classifyAppError(err, context).message;
}
