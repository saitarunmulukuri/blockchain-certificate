/**
 * useDashboardStats — fetches the role-scoped dashboard stats from /api/dashboard/stats.
 * Returns real aggregate figures from the database and blockchain.
 */
import { useState, useEffect, useCallback } from "react";
import { useApi } from "./useApi";
import type { DashboardStats } from "@/types";

interface UseDashboardStatsReturn {
  stats: DashboardStats | null;
  isLoading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useDashboardStats(): UseDashboardStatsReturn {
  const { get } = useApi();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await get<DashboardStats>("/api/dashboard/stats");
      if (result.success) {
        setStats(result.data);
      } else {
        setError(result.error.message);
      }
    } catch {
      setError("Unable to load dashboard statistics.");
    } finally {
      setIsLoading(false);
    }
  }, [get]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = useCallback(() => load(), [load]);

  return { stats, isLoading, error, refresh };
}
