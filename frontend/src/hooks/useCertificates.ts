/**
 * useCertificates — fetch and cache the certificate list.
 *
 * Derives stats (total, active, revoked) from real API data.
 * No fabricated numbers.
 */
import { useState, useEffect, useCallback } from "react";
import { useApi } from "./useApi";
import type { CertificateListItem, CertificateListData } from "@/types";

interface CertStats {
  total: number;
  active: number;
  revoked: number;
}

interface UseCertificatesReturn {
  certificates: CertificateListItem[];
  stats: CertStats;
  total: number;
  isLoading: boolean;
  error: string | null;
  limit: number;
  offset: number;
  refresh: () => void;
  /** Fetch a specific page — limit/offset */
  fetchPage: (limit: number, offset: number) => void;
  /** Reset to page 0 */
  resetPage: () => void;
}

export function useCertificates(
  initialLimit = 50,
  initialOffset = 0,
  issuerUserId?: number
): UseCertificatesReturn {
  const { get } = useApi();
  const [certificates, setCertificates] = useState<CertificateListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState(initialLimit);
  const [offset, setOffset] = useState(initialOffset);

  // Reset offset when issuer filter changes
  useEffect(() => {
    setOffset(0);
  }, [issuerUserId]);

  const load = useCallback(
    async (lim: number, off: number, issuerId?: number) => {
      setIsLoading(true);
      setError(null);
      try {
        const query = new URLSearchParams({
          limit: String(lim),
          offset: String(off),
        });
        if (issuerId !== undefined && issuerId !== null) {
          query.set("issuerUserId", String(issuerId));
        }
        const result = await get<CertificateListData>(
          `/api/certificates?${query.toString()}`
        );
        if (result.success) {
          setCertificates(result.data.certificates);
          setTotal(result.data.total);
        } else {
          setError(result.error.message);
        }
      } catch {
        setError("Unable to reach the server. Check that the backend is running.");
      } finally {
        setIsLoading(false);
      }
    },
    [get]
  );

  useEffect(() => {
    load(limit, offset, issuerUserId);
  }, [load, limit, offset, issuerUserId]);

  const refresh = useCallback(
    () => load(limit, offset, issuerUserId),
    [load, limit, offset, issuerUserId]
  );

  const fetchPage = useCallback(
    (newLimit: number, newOffset: number) => {
      setLimit(newLimit);
      setOffset(newOffset);
    },
    []
  );

  const resetPage = useCallback(() => {
    setOffset(0);
  }, []);

  const derivedStats: CertStats = {
    total,
    active: certificates.filter((c) => !c.isRevoked).length,
    revoked: certificates.filter((c) => c.isRevoked).length,
  };

  return {
    certificates,
    stats: derivedStats,
    total,
    isLoading,
    error,
    limit,
    offset,
    refresh,
    fetchPage,
    resetPage,
  };
}

