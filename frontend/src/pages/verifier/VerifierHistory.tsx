/**
 * VerifierHistory.tsx
 *
 * Real Verification History interface for CertVerify at /verifier/history.
 * Fetches and displays authoritative verification audit logs from GET /api/verification-logs.
 *
 * Specifications:
 *  - Title: Verification History
 *  - Short, useful description
 *  - Table columns:
 *      1. Certificate ID
 *      2. Result (VALID, TAMPERED, REVOKED, NOT FOUND)
 *      3. Date/Time
 *      4. Issuer if available
 *      5. Certificate holder if available
 *      6. Action (Re-verify)
 *  - Compact toolbar with search by Certificate ID, result filter, date sorting
 *  - Subtle, restrained status display
 *  - Proper compact loading skeleton
 *  - Concise empty state: "No verification history yet." + "Verify a Certificate"
 *  - Sanitized error state with Retry action
 *  - Responsive desktop table and mobile card layout
 */
import { useState, useEffect, useMemo, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  History,
  Search,
  RefreshCw,
  ShieldCheck,
  Copy,
  Check,
  FilterX,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { TableSkeleton } from "@/components/dashboard/LoadingSkeletons";
import { ErrorState } from "@/components/dashboard/ErrorState";
import { useApi } from "@/hooks/useApi";
import { formatDate } from "@/lib/utils";
import type { VerificationLogItem, VerificationStatus } from "@/types";

const PAGE_SIZE = 25;

type OutcomeFilter = "ALL" | VerificationStatus;
type SortOrder = "DESC" | "ASC";

export default function VerifierHistory() {
  const { get } = useApi();

  const [logs, setLogs] = useState<VerificationLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters, Sorting & Pagination State
  const [search, setSearch] = useState("");
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeFilter>("ALL");
  const [sortOrder, setSortOrder] = useState<SortOrder>("DESC");
  const [page, setPage] = useState(0);

  // Copy Feedback State
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const copyToClipboard = (text: string, fieldId: string) => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text);
    setCopiedField(fieldId);
    setTimeout(() => setCopiedField(null), 2000);
  };

  // Fetch Verification Logs from backend API
  const fetchLogs = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await get<{
        logs: VerificationLogItem[];
        total: number;
        limit: number;
        offset: number;
      }>(`/api/verification-logs?limit=${PAGE_SIZE}&offset=${page * PAGE_SIZE}`);

      if (res.success) {
        setLogs(res.data.logs);
        setTotal(res.data.total);
      } else {
        setError(res.error.message || "Failed to load verification history.");
      }
    } catch {
      setError("Unable to connect to the server. Please check your network connection.");
    } finally {
      setIsLoading(false);
    }
  }, [get, page]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  // Client-Side Search, Filter & Date Sorting
  const filteredLogs = useMemo(() => {
    let list = [...logs];

    if (outcomeFilter !== "ALL") {
      list = list.filter((item) => item.outcome === outcomeFilter);
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (item) =>
          item.certificateId.toLowerCase().includes(q) ||
          (item.submittedHash && item.submittedHash.toLowerCase().includes(q)) ||
          (item.recipientName && item.recipientName.toLowerCase().includes(q)) ||
          (item.issuerUsername && item.issuerUsername.toLowerCase().includes(q))
      );
    }

    list.sort((a, b) => {
      const timeA = new Date(a.createdAt).getTime();
      const timeB = new Date(b.createdAt).getTime();
      return sortOrder === "DESC" ? timeB - timeA : timeA - timeB;
    });

    return list;
  }, [logs, outcomeFilter, search, sortOrder]);

  const totalPages = Math.ceil(total / PAGE_SIZE);

  const getStatusBadgeVariant = (outcome: VerificationStatus | "ERROR") => {
    switch (outcome) {
      case "VALID":
        return "valid";
      case "TAMPERED":
        return "tampered";
      case "REVOKED":
        return "revoked";
      case "NOT_FOUND":
        return "not_found";
      default:
        return "unknown";
    }
  };

  const formatOutcomeLabel = (outcome: VerificationStatus | "ERROR") => {
    if (outcome === "NOT_FOUND") return "NOT FOUND";
    return outcome;
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* ── Page Header ────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[#040F25]">
              Verification History
            </h1>
            <span className="inline-flex items-center rounded-full bg-[#007EA7]/10 px-2 py-0.5 text-xs font-semibold text-[#007EA7]">
              {total} Record{total === 1 ? "" : "s"}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Immutable audit log of all certificate verification checks performed against the blockchain.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchLogs}
            disabled={isLoading}
            className="h-9 border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50 text-xs"
          >
            <RefreshCw
              className={`size-3.5 mr-1.5 ${isLoading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </Button>

          <Button
            asChild
            size="sm"
            className="h-9 bg-[#007EA7] text-white hover:bg-[#006687] text-xs font-semibold shadow-sm"
          >
            <Link to="/verify">
              <ShieldCheck className="size-3.5 mr-1.5" />
              Verify a Certificate
            </Link>
          </Button>
        </div>
      </div>

      {/* ── Main History Table Container ───────────────────────── */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-sm overflow-hidden">
        {/* Compact Toolbar: Search, Result Filter, Date Sort */}
        <div className="p-3.5 border-b border-[#E2E8F0] bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-1 flex-col sm:flex-row sm:items-center gap-2.5">
            {/* Search Input */}
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by Certificate ID…"
                className="h-8 w-full rounded-lg border border-[#E2E8F0] bg-white pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#007EA7] focus:outline-none focus:ring-1 focus:ring-[#007EA7]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label="Clear search"
                >
                  <FilterX className="size-3.5" />
                </button>
              )}
            </div>

            {/* Result Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1 text-xs">
              {(["ALL", "VALID", "TAMPERED", "REVOKED", "NOT_FOUND"] as OutcomeFilter[]).map(
                (filter) => (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setOutcomeFilter(filter)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                      outcomeFilter === filter
                        ? "bg-[#007EA7] text-white shadow-sm"
                        : "text-slate-600 hover:bg-slate-200/70 bg-white border border-[#E2E8F0]"
                    }`}
                  >
                    {filter === "ALL" ? "All" : filter === "NOT_FOUND" ? "NOT FOUND" : filter}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="flex items-center justify-between md:justify-end gap-3 shrink-0">
            {/* Date Sorting Toggle */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSortOrder((prev) => (prev === "DESC" ? "ASC" : "DESC"))}
              className="h-8 px-2.5 text-[11px] border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50"
              title="Toggle date sort order"
            >
              <ArrowUpDown className="size-3 mr-1.5 text-slate-500" />
              {sortOrder === "DESC" ? "Newest First" : "Oldest First"}
            </Button>

            <span className="text-xs text-slate-500">
              Showing <strong className="text-slate-800">{filteredLogs.length}</strong> of {total}
            </span>
          </div>
        </div>

        {/* Content Area */}
        {isLoading ? (
          <div className="p-6">
            <TableSkeleton rows={5} columns={6} />
          </div>
        ) : error ? (
          <div className="p-8">
            <ErrorState message={error} onRetry={fetchLogs} />
          </div>
        ) : logs.length === 0 ? (
          /* Empty State: No verification history yet */
          <div className="py-14 px-6 text-center">
            <div className="flex size-11 items-center justify-center rounded-full bg-slate-100 text-slate-400 mx-auto mb-3">
              <History className="size-5 text-[#007EA7]" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-bold text-[#040F25]">
              No verification history yet.
            </h3>
            <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
              Verification checks you perform against the blockchain will be immutably recorded here.
            </p>
            <div className="mt-4">
              <Button asChild size="sm" className="h-8 text-xs bg-[#007EA7] text-white hover:bg-[#006687]">
                <Link to="/verify">Verify a Certificate</Link>
              </Button>
            </div>
          </div>
        ) : filteredLogs.length === 0 ? (
          /* Empty State: Filter produced no results */
          <div className="py-12 px-6 text-center">
            <FilterX className="size-7 text-slate-300 mx-auto mb-2" />
            <p className="text-xs font-semibold text-slate-700">No matching records found</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Try adjusting your outcome filter or search keywords.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch("");
                setOutcomeFilter("ALL");
              }}
              className="mt-3 h-7 text-xs border-[#E2E8F0]"
            >
              Reset Filters
            </Button>
          </div>
        ) : (
          <>
            {/* Desktop Table: Certificate ID, Method, Result, Date/Time, Issuer, Certificate holder, Action */}
            <div className="hidden lg:block overflow-x-auto">
              <div className="grid grid-cols-[minmax(160px,1.4fr)_100px_110px_150px_minmax(120px,1.1fr)_minmax(130px,1.1fr)_95px] gap-4 px-6 py-3 border-b border-[#E2E8F0] bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <span>Certificate ID</span>
                <span>Method</span>
                <span>Result</span>
                <span>Date / Time</span>
                <span>Issuer</span>
                <span>Certificate Holder</span>
                <span className="text-right">Action</span>
              </div>

              <div className="divide-y divide-[#E2E8F0] text-xs">
                {filteredLogs.map((item) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-[minmax(160px,1.4fr)_100px_110px_150px_minmax(120px,1.1fr)_minmax(130px,1.1fr)_95px] items-center gap-4 px-6 py-3 hover:bg-slate-50/70 transition-colors"
                  >
                    {/* Certificate ID */}
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-bold text-[#040F25] truncate">
                        {item.certificateId}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(item.certificateId, `id-${item.id}`)}
                        className="text-slate-400 hover:text-[#007EA7] transition-colors p-0.5"
                        title="Copy Certificate ID"
                      >
                        {copiedField === `id-${item.id}` ? (
                          <Check className="size-3 text-emerald-600" />
                        ) : (
                          <Copy className="size-3" />
                        )}
                      </button>
                    </div>

                    {/* Method */}
                    <div>
                      {item.verificationMethod === "DATABASE" ? (
                        <span className="rounded bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 border border-sky-200">
                          Database
                        </span>
                      ) : (
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 border border-slate-200">
                          Blockchain
                        </span>
                      )}
                    </div>

                    {/* Result */}
                    <div>
                      <StatusBadge
                        variant={getStatusBadgeVariant(item.outcome)}
                        label={formatOutcomeLabel(item.outcome)}
                        showDot
                      />
                    </div>

                    {/* Date / Time */}
                    <span className="text-slate-600 font-mono text-[11px]">
                      {formatDate(item.createdAt)}
                    </span>

                    {/* Issuer */}
                    <div className="truncate">
                      {item.issuerUsername ? (
                        <span className="text-slate-900 font-medium">
                          {item.issuerUsername}
                        </span>
                      ) : (
                        <span className="text-slate-400 font-mono">—</span>
                      )}
                    </div>

                    {/* Certificate Holder */}
                    <div className="truncate">
                      {item.recipientName ? (
                        <span className="text-slate-900 font-medium">
                          {item.recipientName}
                        </span>
                      ) : (
                        <span className="text-slate-400 font-mono">—</span>
                      )}
                    </div>

                    {/* Action */}
                    <div className="flex items-center justify-end shrink-0">
                      <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-[11px] font-medium text-slate-600 hover:text-[#007EA7] whitespace-nowrap shrink-0"
                      >
                        <Link to={`/verify?id=${encodeURIComponent(item.certificateId)}`}>
                          Re-verify
                          <ExternalLink className="size-3 ml-1" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Tablet & Mobile Card List */}
            <div className="block lg:hidden divide-y divide-[#E2E8F0]">
              {filteredLogs.map((item) => (
                <div key={item.id} className="p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono font-bold text-[#040F25] truncate">
                        {item.certificateId}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(item.certificateId, `id-m-${item.id}`)}
                        className="text-slate-400 hover:text-[#007EA7] transition-colors p-0.5"
                        title="Copy Certificate ID"
                      >
                        {copiedField === `id-m-${item.id}` ? (
                          <Check className="size-3 text-emerald-600" />
                        ) : (
                          <Copy className="size-3" />
                        )}
                      </button>
                    </div>

                    <StatusBadge
                      variant={getStatusBadgeVariant(item.outcome)}
                      label={formatOutcomeLabel(item.outcome)}
                      showDot
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50/70 p-2.5 rounded-lg border border-[#E2E8F0]">
                    <div>
                      <span className="text-slate-500 block">Method:</span>
                      <span className="text-slate-800 font-semibold mt-0.5 block">
                        {item.verificationMethod === "DATABASE" ? "Database" : "Blockchain"}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-500 block">Date / Time:</span>
                      <span className="text-slate-700 font-mono mt-0.5 block">
                        {formatDate(item.createdAt)}
                      </span>
                    </div>

                    <div className="col-span-2">
                      <span className="text-slate-500 block">Issuer:</span>
                      <span className="text-slate-800 font-medium mt-0.5 block truncate">
                        {item.issuerUsername || "—"}
                      </span>
                    </div>

                    <div className="col-span-2">
                      <span className="text-slate-500 block">Certificate Holder:</span>
                      <span className="text-slate-800 font-medium mt-0.5 block truncate">
                        {item.recipientName || "—"}
                      </span>
                    </div>
                  </div>

                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="w-full h-8 text-xs border-[#E2E8F0] text-slate-700"
                  >
                    <Link to={`/verify?id=${encodeURIComponent(item.certificateId)}`}>
                      Re-verify Certificate
                      <ExternalLink className="size-3 ml-1.5" />
                    </Link>
                  </Button>
                </div>
              ))}
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-[#E2E8F0] px-4 py-3 bg-slate-50/50">
                <span className="text-xs text-slate-500">
                  Page {page + 1} of {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(page - 1)}
                    disabled={page === 0 || isLoading}
                    className="h-8 text-xs"
                  >
                    <ChevronLeft className="size-3.5 mr-1" />
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(page + 1)}
                    disabled={page >= totalPages - 1 || isLoading}
                    className="h-8 text-xs"
                  >
                    Next
                    <ChevronRight className="size-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
