import { useCallback, useMemo } from "react";
import { useAuth } from "@/contexts/AuthContext";
import type { ApiSuccess, ApiError } from "@/types";

export type ApiResult<T> = ApiSuccess<T> | ApiError;

/**
 * Normalizes HTTP status code to human-readable error messages
 * when the server does not provide a specific message.
 */
function getStatusFallbackMessage(status: number): string {
  switch (status) {
    case 400:
      return "The request was invalid or could not be processed.";
    case 401:
      return "Your session has expired. Please sign in again.";
    case 403:
      return "You don't have permission to perform this action.";
    case 404:
      return "The requested record or resource was not found.";
    case 409:
      return "A conflict occurred with an existing certificate or account.";
    case 413:
      return "The uploaded file is too large. Maximum size is 10 MB.";
    case 500:
      return "A server or blockchain error occurred. Please try again.";
    case 502:
    case 503:
    case 504:
      return "The service is temporarily unavailable. Please try again shortly.";
    default:
      return "An unexpected error occurred. Please try again.";
  }
}

/**
 * Derives a programmatic error code from the HTTP status if not provided.
 */
function getErrorCode(status: number): string {
  switch (status) {
    case 400:
      return "BAD_REQUEST";
    case 401:
      return "UNAUTHORIZED";
    case 403:
      return "FORBIDDEN";
    case 404:
      return "NOT_FOUND";
    case 409:
      return "CONFLICT";
    case 413:
      return "FILE_TOO_LARGE";
    case 500:
      return "INTERNAL_ERROR";
    default:
      return status >= 500 ? "SERVER_ERROR" : "CLIENT_ERROR";
  }
}

export function useApi() {
  const { token, logout } = useAuth();

  const request = useCallback(
    async <T>(
      path: string,
      options: RequestInit = {}
    ): Promise<ApiResult<T>> => {
      const headers: Record<string, string> = {
        ...(options.headers as Record<string, string>),
      };

      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }

      let res: Response;
      try {
        res = await fetch(path, { ...options, headers });
      } catch {
        // Network failure, DNS issue, or backend down
        return {
          success: false,
          error: {
            message:
              "Unable to connect to the CertVerify server. Please check your network connection or ensure the backend service is running.",
            code: "NETWORK_ERROR",
            status: 0,
          },
        };
      }

      // 401: Session expired or invalid token
      if (res.status === 401) {
        logout(true);
        return {
          success: false,
          error: {
            message: "Your session has expired. Please sign in again.",
            code: "SESSION_EXPIRED",
            status: 401,
          },
        };
      }

      // Parse response body safely
      let rawJson: unknown = null;
      try {
        const text = await res.text();
        if (text && text.trim().length > 0) {
          rawJson = JSON.parse(text);
        }
      } catch {
        // Response was not JSON (e.g. 502 Bad Gateway HTML, proxy error)
        rawJson = null;
      }

      // Check HTTP error status
      if (!res.ok) {
        const parsed = rawJson as
          | { success?: boolean; error?: { message?: string; code?: string }; message?: string }
          | null;

        const serverMessage =
          parsed?.error?.message ||
          (typeof parsed?.message === "string" ? parsed.message : null) ||
          getStatusFallbackMessage(res.status);

        const serverCode =
          parsed?.error?.code || getErrorCode(res.status);

        return {
          success: false,
          error: {
            message: serverMessage,
            code: serverCode,
            status: res.status,
          },
        };
      }

      // HTTP 2xx Success — normalize to envelope
      if (rawJson && typeof rawJson === "object") {
        const bodyObj = rawJson as Record<string, unknown>;

        // Already formatted with standard { success: true, data: T }
        if (bodyObj["success"] === true && "data" in bodyObj) {
          return rawJson as ApiSuccess<T>;
        }

        // Server returned { success: false, error: ... } inside a 200
        if (bodyObj["success"] === false && bodyObj["error"]) {
          return rawJson as ApiError;
        }

        // Object returned directly without envelope
        return {
          success: true,
          data: rawJson as T,
        };
      }

      // Primitive or empty 204 response
      return {
        success: true,
        data: (rawJson ?? null) as T,
      };
    },
    [token, logout]
  );

  const get = useCallback(
    <T>(path: string) => request<T>(path),
    [request]
  );

  return useMemo(() => ({ get, request }), [get, request]);
}
