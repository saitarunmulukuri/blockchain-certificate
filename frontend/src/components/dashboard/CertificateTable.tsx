/**
 * CertificateTable — Enterprise data table for certificate lists.
 * Used in Admin and Issuer dashboards. Shared structure, role-specific data.
 * Supports: search filter, status filter, loading skeleton, empty/error states.
 */
import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Search,
  ExternalLink,
  FileText,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDate, truncateHex } from "@/lib/utils";
import { StatusBadge } from "./StatusBadge";
import { TableSkeleton } from "./LoadingSkeletons";
import { ErrorState } from "./ErrorState";
import { EmptyState } from "./EmptyState";
import type { CertificateListItem } from "@/types";

type FilterStatus = "all" | "active" | "revoked";

interface CertificateTableProps {
  certificates: CertificateListItem[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  /** Show the issuer column (Admin only) */
  showIssuerColumn?: boolean;
  /** Empty state action label */
  emptyActionLabel?: string;
  /** Empty state action target route */
  emptyActionTo?: string;
  /** Max rows to show without pagination */
  limit?: number;
  /** Route for the "View all" footer link */
  viewAllTo?: string;
}

export function CertificateTable({
  certificates,
  isLoading,
  error,
  onRetry,
  showIssuerColumn = false,
  emptyActionLabel,
  emptyActionTo,
  limit = 10,
  viewAllTo = "/admin/certificates",
}: CertificateTableProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<FilterStatus>("all");

  const filtered = useMemo(() => {
    let items = certificates;
    if (statusFilter === "active") items = items.filter((c) => !c.isRevoked);
    if (statusFilter === "revoked") items = items.filter((c) => c.isRevoked);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      items = items.filter(
        (c) =>
          c.certificateId.toLowerCase().includes(q) ||
          c.sha256Hex.toLowerCase().includes(q) ||
          c.txHash?.toLowerCase().includes(q) ||
          (c.verificationMethod?.toLowerCase().includes(q) ?? false)
      );
    }
    return items.slice(0, limit);
  }, [certificates, statusFilter, search, limit]);

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-sm overflow-hidden">
      {/* Table controls */}
      <div className="flex flex-col gap-3 border-b border-[#E2E8F0] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Search */}
        <div className="relative">
          <Search
            className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by ID or hash…"
            className={cn(
              "h-8 w-full rounded-lg border border-[#E2E8F0] bg-slate-50 pl-8 pr-3 text-xs text-[#040F25]",
              "placeholder:text-slate-400 focus:border-[#007EA7] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#007EA7]/30",
              "sm:w-64"
            )}
            aria-label="Search certificates"
          />
        </div>

        {/* Status filter */}
        <div className="flex items-center gap-1" role="group" aria-label="Filter by status">
          {(["all", "active", "revoked"] as FilterStatus[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatusFilter(f)}
              className={cn(
                "rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize transition-colors",
                statusFilter === f
                  ? "bg-[#007EA7] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              )}
              aria-pressed={statusFilter === f}
            >
              {f === "all" ? "All" : f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Table body */}
      {isLoading ? (
        <TableSkeleton rows={5} columns={showIssuerColumn ? 5 : 4} />
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={
            search || statusFilter !== "all"
              ? "No matching certificates"
              : "No certificates yet"
          }
          description={
            search || statusFilter !== "all"
              ? "Try adjusting your search or filter."
              : "Certificates registered on the blockchain will appear here."
          }
          actionLabel={emptyActionLabel}
          actionTo={emptyActionTo}
        />
      ) : (
        <>
          <div className="overflow-x-auto">
            {/* Header row — desktop only */}
            <div
              className={cn(
                "hidden border-b border-[#E2E8F0] bg-slate-50/60 px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 sm:grid gap-3 items-center",
                showIssuerColumn
                  ? "grid-cols-[2fr_1.5fr_1.5fr_auto_auto_auto]"
                  : "grid-cols-[2fr_1.5fr_auto_auto_auto]"
              )}
            >
              <span>Certificate ID</span>
              {showIssuerColumn && <span>Issuer User ID</span>}
              <span>SHA-256</span>
              <span>Status</span>
              <span>Registered</span>
              <span className="text-right">Action</span>
            </div>

            <div className="divide-y divide-[#E2E8F0]">
              {filtered.map((cert) => (
                <div
                  key={cert.certificateId}
                  className={cn(
                    "grid items-center gap-3 px-4 py-3 text-xs hover:bg-slate-50/50 transition-colors",
                    "grid-cols-1 sm:grid-cols-[2fr_1.5fr_auto_auto_auto]",
                    showIssuerColumn && "sm:grid-cols-[2fr_1.5fr_1.5fr_auto_auto_auto]"
                  )}
                >
                  {/* Certificate ID */}
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-[#E2E8F0] bg-slate-50">
                      <FileText className="size-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    </div>
                    <span className="truncate font-mono font-medium text-[#040F25] text-[11px]">
                      {cert.certificateId}
                    </span>
                    {cert.verificationMethod === "DATABASE" ? (
                      <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[9px] font-semibold text-sky-700 border border-sky-200 shrink-0">
                        DB
                      </span>
                    ) : (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-600 border border-slate-200 shrink-0">
                        CHAIN
                      </span>
                    )}
                  </div>

                  {/* Issuer column (admin only) */}
                  {showIssuerColumn && (
                    <span className="hidden sm:block text-slate-500 font-mono text-[11px] truncate">
                      {cert.issuerUserId ?? "—"}
                    </span>
                  )}

                  {/* SHA-256 hash */}
                  <span className="hidden sm:block font-mono text-[11px] text-slate-500 truncate">
                    {truncateHex(cert.sha256Hex, 8, 6)}
                  </span>

                  {/* Status */}
                  <div className="shrink-0">
                    <StatusBadge
                      variant={cert.isRevoked ? "revoked" : "active"}
                      label={cert.isRevoked ? "Revoked" : "Active"}
                    />
                  </div>

                  {/* Date */}
                  <span className="hidden sm:block text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                    {formatDate(cert.registeredAt)}
                  </span>

                  {/* Action */}
                  <div className="flex justify-end">
                    <Link
                      to={`/certificates/${encodeURIComponent(cert.certificateId)}`}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-slate-600 shadow-sm whitespace-nowrap shrink-0",
                        "hover:border-[#007EA7]/30 hover:text-[#007EA7] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#007EA7]"
                      )}
                      aria-label={`View certificate ${cert.certificateId}`}
                    >
                      <ExternalLink className="size-3 shrink-0" />
                      <span className="hidden sm:inline">View</span>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Footer row count */}
          {certificates.length > limit && (
            <div className="flex items-center justify-between border-t border-[#E2E8F0] px-4 py-2.5 bg-slate-50/60">
              <p className="text-[11px] text-slate-500">
                Showing {filtered.length} of {certificates.length} certificates
              </p>
              <Link
                to={viewAllTo}
                className="flex items-center gap-1 text-[11px] font-semibold text-[#007EA7] hover:underline"
              >
                View all <ChevronRight className="size-3" />
              </Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}
