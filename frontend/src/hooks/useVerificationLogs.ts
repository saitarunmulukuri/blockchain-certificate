/**
 * useVerificationLogs — fetch verification logs from /api/verification-logs.
 * Role-based scoping is enforced server-side:
 *   ADMIN: all logs
 *   VERIFIER/ISSUER: only own logs
 */
import { useState, useEffect, useCallback } from "react";
import { useApi } from "./useApi";
import type { VerificationLogItem } from "@/types";

interface VerificationLogsData {
  logs: VerificationLogItem[];
  total: number;
  limit: number;
  offset: number;
}

interface UseVerificationLogsReturn {
  logs: VerificationLogItem[];
  total: number;
  isLoading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useVerificationLogs(limit = 15): UseVerificationLogsReturn {
  const { get } = useApi();
  const [logs, setLogs] = useState<VerificationLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await get<VerificationLogsData>(
        `/api/verification-logs?limit=${limit}`
      );
      if (result.success) {
        setLogs(result.data.logs);
        setTotal(result.data.total);
      } else {
        setError(result.error.message);
      }
    } catch {
      setError("Unable to reach the server.");
    } finally {
      setIsLoading(false);
    }
  }, [get, limit]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = useCallback(() => load(), [load]);

  return { logs, total, isLoading, error, refresh };
}
