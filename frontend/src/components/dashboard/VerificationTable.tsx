/**
 * VerificationTable — Real verification audit log table.
 * Used in Verifier and Admin dashboards. 
 * Real data from /api/verification-logs — no fabricated records.
 */
import { useMemo, useState } from "react";
import { Search, ShieldCheck, History } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDate, truncateHex } from "@/lib/utils";
import { StatusBadge, verificationStatusVariant } from "./StatusBadge";
import { TableSkeleton } from "./LoadingSkeletons";
import { ErrorState } from "./ErrorState";
import { EmptyState } from "./EmptyState";
import type { VerificationLogItem } from "@/types";

interface VerificationTableProps {
  logs: VerificationLogItem[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  /** Show the "Requested by" column — admin only */
  showRequesterColumn?: boolean;
  limit?: number;
}

export function VerificationTable({
  logs,
  isLoading,
  error,
  onRetry,
  showRequesterColumn = false,
  limit = 10,
}: VerificationTableProps) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    let items = logs;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      items = items.filter(
        (l) =>
          l.certificateId.toLowerCase().includes(q) ||
          l.outcome.toLowerCase().includes(q)
      );
    }
    return items.slice(0, limit);
  }, [logs, search, limit]);

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-sm overflow-hidden">
      {/* Controls */}
      <div className="flex items-center gap-3 border-b border-[#E2E8F0] px-4 py-3">
        <div className="relative">
          <Search
            className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by cert ID or outcome…"
            className={cn(
              "h-8 w-full rounded-lg border border-[#E2E8F0] bg-slate-50 pl-8 pr-3 text-xs text-[#040F25]",
              "placeholder:text-slate-400 focus:border-[#007EA7] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#007EA7]/30",
              "sm:w-64"
            )}
            aria-label="Search verification logs"
          />
        </div>
      </div>

      {/* Body */}
      {isLoading ? (
        <TableSkeleton rows={5} columns={showRequesterColumn ? 4 : 3} />
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={search ? Search : History}
          title={search ? "No matching records" : "No verification history yet"}
          description={
            search
              ? "Try adjusting your search term."
              : "Verification checks you perform will generate immutable audit logs recorded here."
          }
          actionLabel={search ? undefined : "Check Certificate"}
          actionTo={search ? undefined : "/verify"}
          compact={true}
        />
      ) : (
        <>
          {/* Header row — desktop only */}
          <div
            className={cn(
              "hidden border-b border-[#E2E8F0] bg-slate-50/60 px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 sm:grid gap-3",
              showRequesterColumn
                ? "grid-cols-[2fr_1fr_auto_auto_auto]"
                : "grid-cols-[2fr_1fr_auto_auto]"
            )}
          >
            <span>Certificate ID</span>
            <span>Submitted Hash</span>
            {showRequesterColumn && <span>Requested By</span>}
            <span>Outcome</span>
            <span>Time</span>
          </div>

          <div className="divide-y divide-[#E2E8F0]">
            {filtered.map((log) => (
              <div
                key={log.id}
                className={cn(
                  "grid items-center gap-3 px-4 py-3 text-xs hover:bg-slate-50/50 transition-colors",
                  "grid-cols-1 sm:grid-cols-[2fr_1fr_auto_auto]",
                  showRequesterColumn && "sm:grid-cols-[2fr_1fr_auto_auto_auto]"
                )}
              >
                {/* Certificate ID */}
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-[#E2E8F0] bg-slate-50">
                    <ShieldCheck className="size-3.5 text-slate-400" aria-hidden="true" />
                  </div>
                  <span className="truncate font-mono font-medium text-[#040F25] text-[11px]">
                    {log.certificateId}
                  </span>
                </div>

                {/* Submitted hash */}
                <span className="hidden sm:block font-mono text-[11px] text-slate-500">
                  {truncateHex(log.submittedHash, 8, 6)}
                </span>

                {/* Requester (admin only) */}
                {showRequesterColumn && (
                  <span className="hidden sm:block text-[11px] text-slate-500">
                    {log.requestedByUserId ?? "—"}
                  </span>
                )}

                {/* Outcome badge */}
                <div>
                  <StatusBadge
                    variant={verificationStatusVariant(log.outcome)}
                    label={log.outcome.replace("_", " ")}
                  />
                </div>

                {/* Timestamp */}
                <span className="hidden sm:block text-[11px] text-slate-500">
                  {formatDate(log.createdAt)}
                </span>
              </div>
            ))}
          </div>

          {logs.length > limit && (
            <div className="border-t border-[#E2E8F0] px-4 py-2.5 bg-slate-50/60">
              <p className="text-[11px] text-slate-500">
                Showing {filtered.length} of {logs.length} records
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
