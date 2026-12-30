import { env } from "@/config/env";
import {
  isBrowserOffline,
  STANDARD_ERROR_MESSAGES,
} from "@/lib/error-handler";
import type { ApiErrorResponse, ApiResponse } from "@/types/api";
import { devLogger } from "@/utils/logger";

export interface ConnectivitySnapshot {
  connectionIssue: boolean;
  isOffline: boolean;
}

type ConnectivityListener = (state: ConnectivitySnapshot) => void;
const connectivityListeners = new Set<ConnectivityListener>();
let lastConnectivityState: ConnectivitySnapshot = {
  connectionIssue: false,
  isOffline: false,
};

export function subscribeConnectivityStatus(listener: ConnectivityListener): () => void {
  connectivityListeners.add(listener);
  listener(lastConnectivityState);
  return () => {
    connectivityListeners.delete(listener);
  };
}

function emitConnectivity(next: ConnectivitySnapshot) {
  if (
    lastConnectivityState.connectionIssue === next.connectionIssue &&
    lastConnectivityState.isOffline === next.isOffline
  ) {
    return;
  }
  lastConnectivityState = next;
  connectivityListeners.forEach((fn) => fn(next));
}

export function resetConnectivityState(): void {
  emitConnectivity({ connectionIssue: false, isOffline: isBrowserOffline() });
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;
  readonly isNetworkError: boolean;
  readonly isTimeout: boolean;

  constructor(options: {
    message: string;
    status?: number;
    code?: string;
    requestId?: string;
    isNetworkError?: boolean;
    isTimeout?: boolean;
  }) {
    super(options.message);
    this.name = "ApiClientError";
    this.status = options.status ?? 0;
    this.code = options.code ?? "API_ERROR";
    this.requestId = options.requestId;
    this.isNetworkError = options.isNetworkError ?? false;
    this.isTimeout = options.isTimeout ?? false;
  }
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  accessToken?: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
  retries?: number;
  signal?: AbortSignal;
  cache?: RequestCache;
  next?: {
    revalidate?: number | false;
    tags?: string[];
  };
}

const DEFAULT_TIMEOUT_MS = 25000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeBearerToken(rawToken?: string): string | undefined {
  if (!rawToken) return undefined;
  let cleaned = rawToken.trim();
  if (cleaned.toLowerCase().startsWith("bearer ")) {
    cleaned = cleaned.slice(7).trim();
  }
  // Access tokens must be 3-segment JWTs; never forward API keys or opaque refresh tokens
  if (!cleaned || cleaned.split(".").length !== 3) {
    return undefined;
  }
  return cleaned;
}

function isApiErrorBody(value: unknown): value is ApiErrorResponse {
  return (
    typeof value === "object" &&
    value !== null &&
    "success" in value &&
    (value as { success: unknown }).success === false &&
    "error" in value
  );
}

export class ApiClient {
  private readonly baseUrl: string;
  private readonly inflightGets = new Map<string, Promise<ApiResponse<unknown>>>();

  constructor(baseUrl: string = env.apiUrl) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<ApiResponse<T>> {
    const {
      method = "GET",
      body,
      accessToken,
      headers = {},
      timeoutMs = DEFAULT_TIMEOUT_MS,
      retries = 0,
      signal,
      cache,
      next,
    } = options;

    const rawPath = path.startsWith("/") ? path : `/${path}`;
    const normalizedPath =
      this.baseUrl.toLowerCase().endsWith("/api/v1") && rawPath.toLowerCase().startsWith("/api/v1/")
        ? rawPath.slice(7)
        : rawPath;
    const url = `${this.baseUrl}${normalizedPath}`;
    const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
    const isAuthenticated = Boolean(accessToken);
    // Bounded retries only for safe idempotent GET requests — never double-submit mutations
    const maxRetries = method === "GET" ? Math.max(0, Math.min(2, retries)) : 0;

    let lastError: ApiClientError | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      const abortHandler = () => controller.abort();
      signal?.addEventListener("abort", abortHandler, { once: true });

      try {
        devLogger.info(`API ${method} ${normalizedPath}`, { attempt: attempt + 1 });

        const reqHeaders: Record<string, string> = {
          Accept: "application/json",
          ...headers,
        };
        const bearerToken = normalizeBearerToken(accessToken);
        if (bearerToken) {
          reqHeaders.Authorization = `Bearer ${bearerToken}`;
        }
        if (body !== undefined && !isFormData) {
          reqHeaders["Content-Type"] = "application/json";
        }

        const fetchInit: RequestInit & {
          next?: { revalidate?: number | false; tags?: string[] };
        } = {
          method,
          headers: reqHeaders,
          body:
            body === undefined
              ? undefined
              : isFormData
                ? (body as FormData)
                : JSON.stringify(body),
          signal: controller.signal,
        };

        // Never share or cache authenticated or mutating responses
        if (isAuthenticated || method !== "GET") {
          fetchInit.cache = "no-store";
        } else if (next) {
          fetchInit.next = next;
        } else {
          fetchInit.cache = cache ?? "no-store";
        }

        const response = await fetch(url, fetchInit);

        clearTimeout(timeoutId);
        signal?.removeEventListener("abort", abortHandler);

        const requestId = response.headers.get("X-Request-ID") ?? undefined;
        let parsed: unknown = null;

        try {
          parsed = await response.json();
        } catch {
          parsed = null;
        }

        if (!response.ok) {
          if (isApiErrorBody(parsed)) {
            const safeMsg =
              response.status >= 500
                ? STANDARD_ERROR_MESSAGES.serverUnavailable
                : parsed.error.message || STANDARD_ERROR_MESSAGES.unexpected;
            throw new ApiClientError({
              message: safeMsg,
              status: response.status,
              code: parsed.error.code || `HTTP_${response.status}`,
              requestId: parsed.meta?.request_id ?? requestId,
            });
          }
          throw new ApiClientError({
            message:
              response.status >= 500
                ? STANDARD_ERROR_MESSAGES.serverUnavailable
                : response.status === 401
                  ? STANDARD_ERROR_MESSAGES.sessionExpired
                  : response.status === 403
                    ? STANDARD_ERROR_MESSAGES.permissionDenied
                    : STANDARD_ERROR_MESSAGES.unexpected,
            status: response.status,
            code: `HTTP_${response.status}`,
            requestId,
          });
        }

        emitConnectivity({ connectionIssue: false, isOffline: false });
        return parsed as ApiResponse<T>;
      } catch (err) {
        clearTimeout(timeoutId);
        signal?.removeEventListener("abort", abortHandler);

        if (err instanceof ApiClientError) {
          lastError = err;
          if (err.status >= 400 && err.status < 500) {
            throw err;
          }
        } else if (err instanceof Error && err.name === "AbortError") {
          lastError = new ApiClientError({
            message: STANDARD_ERROR_MESSAGES.timeout,
            code: "REQUEST_TIMEOUT",
            isTimeout: true,
          });
        } else {
          const offlineNow = isBrowserOffline();
          emitConnectivity({ connectionIssue: true, isOffline: offlineNow });
          lastError = new ApiClientError({
            message: offlineNow
              ? STANDARD_ERROR_MESSAGES.offline
              : STANDARD_ERROR_MESSAGES.serverUnavailable,
            code: offlineNow ? "OFFLINE" : "NETWORK_ERROR",
            isNetworkError: true,
          });
        }

        devLogger.warn(`API ${method} ${normalizedPath} failed`, {
          attempt: attempt + 1,
          code: lastError.code,
          status: lastError.status,
        });

        if (attempt < maxRetries) {
          await sleep(250 * (attempt + 1));
        }
      }
    }

    throw (
      lastError ??
      new ApiClientError({
        message: "Unknown API client error.",
        code: "UNKNOWN_ERROR",
      })
    );
  }

  get<T>(path: string, options?: Omit<RequestOptions, "method" | "body">): Promise<ApiResponse<T>> {
    if (options?.signal) {
      return this.request<T>(path, { ...options, method: "GET" });
    }
    const rawPath = path.startsWith("/") ? path : `/${path}`;
    const normalizedPath =
      this.baseUrl.toLowerCase().endsWith("/api/v1") && rawPath.toLowerCase().startsWith("/api/v1/")
        ? rawPath.slice(7)
        : rawPath;
    const tokenKey = normalizeBearerToken(options?.accessToken) ?? "";
    const dedupKey = `${normalizedPath}::${tokenKey}`;
    const existing = this.inflightGets.get(dedupKey);
    if (existing) {
      return existing as Promise<ApiResponse<T>>;
    }
    const promise = this.request<T>(path, { ...options, method: "GET" }).finally(() => {
      this.inflightGets.delete(dedupKey);
    });
    this.inflightGets.set(dedupKey, promise as Promise<ApiResponse<unknown>>);
    return promise;
  }

  post<T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, "method" | "body">
  ): Promise<ApiResponse<T>> {
    return this.request<T>(path, { ...options, method: "POST", body });
  }

  put<T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, "method" | "body">
  ): Promise<ApiResponse<T>> {
    return this.request<T>(path, { ...options, method: "PUT", body });
  }

  patch<T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, "method" | "body">
  ): Promise<ApiResponse<T>> {
    return this.request<T>(path, { ...options, method: "PATCH", body });
  }

  delete<T>(
    path: string,
    options?: Omit<RequestOptions, "method" | "body">
  ): Promise<ApiResponse<T>> {
    return this.request<T>(path, { ...options, method: "DELETE" });
  }
}

export const apiClient = new ApiClient();
