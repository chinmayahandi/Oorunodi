import { env } from "@/config/env";
import { ApiClientError, apiClient } from "@/services/api-client";
import type { ApiResponse, MediaAsset } from "@/types/api";

export type UploadAssetScope =
  | "user_profile"
  | "business_profile"
  | "business_cover"
  | "business_gallery"
  | "business_document"
  | "service_image"
  | "service_cover"
  | "service_gallery"
  | "destination_image";

export interface UploadAssetOptions {
  scope: UploadAssetScope;
  file: File;
  businessId?: string;
  serviceId?: string;
  destinationId?: string;
  documentType?:
    | "registration"
    | "identity"
    | "licence"
    | "tax_registration"
    | "permit"
    | "safety_certificate"
    | "other";
  categoryId?: string;
  documentLabel?: string;
  altText?: string;
  onProgress?: (percent: number) => void;
}

/**
 * Upload media through FastAPI with XMLHttpRequest progress tracking.
 */
export function uploadMediaAsset(
  accessToken: string,
  options: UploadAssetOptions
): Promise<ApiResponse<MediaAsset>> {
  const formData = new FormData();
  formData.append("file", options.file);
  formData.append("scope", options.scope);
  if (options.businessId) formData.append("business_id", options.businessId);
  if (options.serviceId) formData.append("service_id", options.serviceId);
  if (options.destinationId) formData.append("destination_id", options.destinationId);
  if (options.documentType) formData.append("document_type", options.documentType);
  if (options.categoryId) formData.append("category_id", options.categoryId);
  if (options.documentLabel) formData.append("document_label", options.documentLabel);
  if (options.altText) formData.append("alt_text", options.altText);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${env.apiUrl}/storage/upload`);
    xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    xhr.setRequestHeader("Accept", "application/json");
    xhr.timeout = 30000;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && options.onProgress) {
        options.onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed as ApiResponse<MediaAsset>);
          return;
        }
        reject(
          new ApiClientError({
            message: parsed?.error?.message ?? `Upload failed with status ${xhr.status}.`,
            status: xhr.status,
            code: parsed?.error?.code ?? `HTTP_${xhr.status}`,
            requestId: parsed?.meta?.request_id,
          })
        );
      } catch {
        reject(
          new ApiClientError({
            message: `Upload failed with HTTP ${xhr.status}.`,
            status: xhr.status,
            code: `HTTP_${xhr.status}`,
          })
        );
      }
    };

    xhr.onerror = () => {
      reject(
        new ApiClientError({
          message: "Network error occurred during media upload.",
          code: "UPLOAD_NETWORK_ERROR",
          isNetworkError: true,
        })
      );
    };

    xhr.ontimeout = () => {
      reject(
        new ApiClientError({
          message: "Media upload timed out.",
          code: "UPLOAD_TIMEOUT",
          isTimeout: true,
        })
      );
    };

    xhr.send(formData);
  });
}

export function requestSignedDocumentUrl(accessToken: string, assetId: string) {
  return apiClient.post<{
    asset_id: string;
    access_url: string;
    expires_at: number;
    delivery_type: string;
  }>(`/storage/assets/${assetId}/access-url`, { ttl_seconds: 300 }, { accessToken });
}
