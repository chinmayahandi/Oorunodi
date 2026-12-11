import { apiClient } from "@/services/api-client";
import type { ApiResponse, HealthStatus } from "@/types/api";

export async function fetchBackendHealth(signal?: AbortSignal): Promise<ApiResponse<HealthStatus>> {
  return apiClient.get<HealthStatus>("/health", {
    timeoutMs: 5000,
    retries: 1,
    signal,
  });
}
