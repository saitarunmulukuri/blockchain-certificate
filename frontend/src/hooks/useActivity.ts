/**
 * useActivity — fetch the activity feed from /api/activity.
 * Role-based scoping is enforced server-side.
 */
import { useState, useEffect, useCallback } from "react";
import { useApi } from "./useApi";
import type { ActivityItem } from "@/types";

interface ActivityData {
  activity: ActivityItem[];
  total: number;
  limit: number;
  offset: number;
}

interface UseActivityReturn {
  activity: ActivityItem[];
  total: number;
  isLoading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useActivity(limit = 20): UseActivityReturn {
  const { get } = useApi();
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await get<ActivityData>(`/api/activity?limit=${limit}`);
      if (result.success) {
        setActivity(result.data.activity);
        setTotal(result.data.total);
      } else {
        setError(result.error.message);
      }
    } catch {
      setError("Unable to reach the server. Check that the backend is running.");
    } finally {
      setIsLoading(false);
    }
  }, [get, limit]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = useCallback(() => load(), [load]);

  return { activity, total, isLoading, error, refresh };
}
