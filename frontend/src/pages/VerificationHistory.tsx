import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  History,
  ShieldCheck,
  CheckCircle,
  XCircle,
  AlertTriangle,
  HelpCircle,
  RefreshCw,
  Hash,
  ArrowRight,
} from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/dashboard/ErrorState";
import { formatDate, truncateHex } from "@/lib/utils";
import type { VerificationLogItem, VerificationStatus } from "@/types";

export default function VerificationHistory() {
  const { get } = useApi();
  const [logs, setLogs] = useState<VerificationLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await get<{ logs: VerificationLogItem[]; total: number }>(
        "/api/verification-logs"
      );
      if (res.success) {
        setLogs(Array.isArray(res.data?.logs) ? res.data.logs : []);
        setTotal(res.data?.total ?? 0);
      } else {
        setError(res.error?.message || "Failed to load verification history.");
      }
    } catch {
      setError("An unexpected network error occurred while loading history.");
    } finally {
      setIsLoading(false);
    }
  }, [get]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const outcomeBadge = (outcome: VerificationStatus | "ERROR") => {
    switch (outcome) {
      case "VALID":
        return (
          <Badge variant="success">
            <CheckCircle className="size-3" />
            VALID
          </Badge>
        );
      case "TAMPERED":
        return (
          <Badge variant="warning">
            <AlertTriangle className="size-3" />
            TAMPERED
          </Badge>
        );
      case "REVOKED":
        return (
          <Badge variant="destructive">
            <XCircle className="size-3" />
            REVOKED
          </Badge>
        );
      case "NOT_FOUND":
        return (
          <Badge variant="outline">
            <HelpCircle className="size-3" />
            NOT FOUND
          </Badge>
        );
      default:
        return <Badge variant="outline">{outcome}</Badge>;
    }
  };

  return (
    <div className="w-full flex flex-col gap-6">
      {/* ── Page Header ── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#040F25]">Verification History</h1>
          <p className="mt-1 text-sm text-slate-500">
            Log of past certificate verification checks performed in the system.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={fetchLogs} disabled={isLoading}>
            <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button asChild size="sm">
            <Link to="/verify">
              <ShieldCheck className="size-3.5" />
              Verify Certificate
            </Link>
          </Button>
        </div>
      </div>

      {/* ── Table Container ── */}
      <div className="rounded-xl border border-border bg-white">
        <div className="border-b border-border px-6 py-4">
          <h2 className="text-base font-semibold text-foreground">Verification Log</h2>
          <p className="text-xs text-muted-foreground">
            {total} record{total !== 1 ? "s" : ""}
          </p>
        </div>

        {isLoading ? (
          <div className="divide-y divide-border">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-6 py-4">
                <Skeleton className="size-9 rounded-lg" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-56" />
                </div>
                <Skeleton className="h-6 w-20 rounded" />
              </div>
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={fetchLogs} />
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-4 py-20 text-center">
            <History className="size-12 text-muted-foreground/30" aria-hidden="true" />
            <div>
              <p className="text-sm font-medium text-foreground">No verification records found</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Run your first certificate verification to start building an audit history.
              </p>
            </div>
            <Button asChild size="sm">
              <Link to="/verify">
                <ShieldCheck className="size-3.5" />
                Verify a Certificate
              </Link>
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-6 py-3.5">Certificate ID</th>
                  <th className="px-6 py-3.5">Outcome</th>
                  <th className="px-6 py-3.5">Submitted SHA-256</th>
                  <th className="px-6 py-3.5">Date &amp; Time</th>
                  <th className="px-6 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.map((log) => (
                  <tr key={log.id} className="transition-colors hover:bg-slate-50/50">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/certificates/${encodeURIComponent(log.certificateId)}`}
                          className="font-semibold text-foreground hover:text-[#007EA7] hover:underline"
                        >
                          {log.certificateId}
                        </Link>
                        {log.verificationMethod === "DATABASE" ? (
                          <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[9px] font-semibold text-sky-700 border border-sky-200 shrink-0">
                            DB
                          </span>
                        ) : (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-600 border border-slate-200 shrink-0">
                            CHAIN
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-6 py-4">{outcomeBadge(log.outcome)}</td>

                    <td className="px-6 py-4 font-mono text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Hash className="size-3 text-slate-400" />
                        {truncateHex(log.submittedHash, 10, 8)}
                      </span>
                    </td>

                    <td className="px-6 py-4 text-xs text-muted-foreground">
                      {formatDate(log.createdAt)}
                    </td>

                    <td className="px-6 py-4 text-right">
                      <Button variant="ghost" size="sm" asChild>
                        <Link to="/verify">
                          Verify
                          <ArrowRight className="size-3" />
                        </Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
