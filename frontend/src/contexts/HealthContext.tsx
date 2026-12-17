/**
 * HealthContext — polls GET /api/health every 30 s and exposes live status
 * to the Navbar system indicator and System Status panel.
 */
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from "react";
import type { HealthResponse } from "@/types";

export type SystemStatus = "online" | "offline" | "checking" | "unknown";

interface HealthContextType {
  status: SystemStatus;
  health: HealthResponse | null;
  lastChecked: Date | null;
  isChecking: boolean;
  refresh: () => Promise<void>;
}

const HealthContext = createContext<HealthContextType | undefined>(undefined);

const POLL_INTERVAL_MS = 30_000;

export function HealthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SystemStatus>("checking");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const [isChecking, setIsChecking] = useState<boolean>(false);
  const lastCheckedRef = useRef<Date | null>(null);

  const check = useCallback(async () => {
    setIsChecking(true);
    try {
      const res = await fetch("/api/health", { signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        const data = (await res.json()) as HealthResponse;
        if (data && (data.status === "running" || data.success === true)) {
          setHealth(data);
          setStatus("online");
        } else {
          setHealth(null);
          setStatus("offline");
        }
      } else {
        setHealth(null);
        setStatus("offline");
      }
    } catch {
      // Normal offline condition: backend stopped or unreachable
      setHealth(null);
      setStatus("offline");
    } finally {
      const now = new Date();
      lastCheckedRef.current = now;
      setLastChecked(now);
      setIsChecking(false);
    }
  }, []);

  useEffect(() => {
    // Initial check immediately
    check();

    // Periodic check every 30s
    const intervalId = setInterval(check, POLL_INTERVAL_MS);

    // Recheck when user returns to this browser tab
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        const last = lastCheckedRef.current;
        if (!last || Date.now() - last.getTime() > 10_000) {
          check();
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [check]);

  return (
    <HealthContext.Provider
      value={{
        status,
        health,
        lastChecked,
        isChecking,
        refresh: check,
      }}
    >
      {children}
    </HealthContext.Provider>
  );
}

export function useHealth(): HealthContextType {
  const context = useContext(HealthContext);
  if (context === undefined) {
    throw new Error("useHealth must be used within a HealthProvider");
  }
  return context;
}

