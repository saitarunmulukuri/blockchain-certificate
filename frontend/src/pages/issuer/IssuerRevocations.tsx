/**
 * IssuerRevocations.tsx
 *
 * Dedicated Revocations page for ISSUER role at /issuer/revocations.
 * Lists all certificates originally issued by this account that have been
 * revoked on the blockchain ledger.
 *
 * Features:
 *  - Real authoritative data from GET /api/certificates
 *  - Filtered to isRevoked === true
 *  - Displays Certificate ID, Recipient Name, Status (REVOKED), Registered Date,
 *    Issuer, and Blockchain Transaction Hash / Block Number
 *  - Live search by Certificate ID, Recipient name, or SHA-256 hash
 *  - Restrained, enterprise SaaS visual aesthetics (CertVerify design system)
 *  - Clean concise empty state when no revocations exist
 *  - Inspection details modal integration
 */
import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  ShieldOff,
  Search,
  RefreshCw,
  Eye,
  ShieldCheck,
  FolderOpen,
  FilterX,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { TableSkeleton } from "@/components/dashboard/LoadingSkeletons";
import { ErrorState } from "@/components/dashboard/ErrorState";
import { useCertificates } from "@/hooks/useCertificates";
import { formatDate, truncateHex } from "@/lib/utils";

const PAGE_SIZE = 25;

export default function IssuerRevocations() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);

  // Copy feedback state
  const [copiedTx, setCopiedTx] = useState<string | null>(null);

  const copyTx = (txHash: string) => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(txHash);
    setCopiedTx(txHash);
    setTimeout(() => setCopiedTx(null), 2000);
  };

  // Fetch certificates scoped to current issuer
  const {
    certificates,
    isLoading,
    error,
    refresh,
  } = useCertificates(100, 0);

  // Strictly filter for revoked certificates
  const revokedCertificates = useMemo(() => {
    return certificates.filter((c) => c.isRevoked);
  }, [certificates]);

  // Client-side text search
  const filteredRevocations = useMemo(() => {
    if (!search.trim()) return revokedCertificates;
    const q = search.trim().toLowerCase();
    return revokedCertificates.filter(
      (c) =>
        c.certificateId.toLowerCase().includes(q) ||
        (c.recipientName && c.recipientName.toLowerCase().includes(q)) ||
        (c.originalFilename && c.originalFilename.toLowerCase().includes(q)) ||
        c.sha256Hex.toLowerCase().includes(q) ||
        (c.txHash ? c.txHash.toLowerCase().includes(q) : false)
    );
  }, [revokedCertificates, search]);

  const totalPages = Math.ceil(filteredRevocations.length / PAGE_SIZE) || 1;
  const pagedRevocations = useMemo(() => {
    const start = page * PAGE_SIZE;
    return filteredRevocations.slice(start, start + PAGE_SIZE);
  }, [filteredRevocations, page]);

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
  };

  return (
    <div className="space-y-6">
      {/* ── Page Header ────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#040F25]">
            Revocations
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Audit trail of certificates revoked on the blockchain ledger issued by your account.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={isLoading}
            className="h-9 border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50"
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
            variant="outline"
            className="h-9 border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50"
          >
            <Link to="/issuer/certificates">
              <FolderOpen className="size-3.5 mr-1.5 text-slate-500" />
              All Certificates
            </Link>
          </Button>
        </div>
      </div>

      {/* ── Main Content Container ─────────────────────────────── */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-sm overflow-hidden">
        {/* Toolbar: Search */}
        <div className="p-4 border-b border-[#E2E8F0] bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder="Search by Certificate ID, recipient, or hash…"
              className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-white pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#007EA7] focus:outline-none focus:ring-1 focus:ring-[#007EA7]"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setPage(0);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label="Clear search"
              >
                <FilterX className="size-3.5" />
              </button>
            )}
          </div>

          <div className="text-xs text-slate-500">
            Showing <strong className="text-slate-800">{filteredRevocations.length}</strong> record
            {filteredRevocations.length === 1 ? "" : "s"}
          </div>
        </div>

        {/* State Handling: Loading, Error, Empty, Table */}
        {isLoading ? (
          <div className="p-6">
            <TableSkeleton rows={5} columns={6} />
          </div>
        ) : error ? (
          <div className="p-8">
            <ErrorState
              message={error}
              onRetry={refresh}
            />
          </div>
        ) : revokedCertificates.length === 0 ? (
          /* Empty State: No revocations on record */
          <div className="py-16 px-6 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-400 mx-auto mb-3">
              <ShieldCheck className="size-6 text-emerald-600" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-bold text-[#040F25]">
              No Revoked Certificates
            </h3>
            <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
              All certificates issued under your account are currently in good standing on the blockchain.
            </p>
            <div className="mt-4">
              <Button asChild size="sm" variant="outline" className="h-8 text-xs border-[#E2E8F0]">
                <Link to="/issuer/certificates">View Active Certificates</Link>
              </Button>
            </div>
          </div>
        ) : filteredRevocations.length === 0 ? (
          /* Empty State: Search filter returned no results */
          <div className="py-14 px-6 text-center">
            <FilterX className="size-8 text-slate-300 mx-auto mb-2" />
            <p className="text-xs font-semibold text-slate-700">No matching revocations found</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              No revoked certificates match &ldquo;{search}&rdquo;.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch("");
                setPage(0);
              }}
              className="mt-3 h-7 text-xs border-[#E2E8F0]"
            >
              Clear Search
            </Button>
          </div>
        ) : (
          /* Table View */
          <>
            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <div className="min-w-[960px]">
                {/* Header Row */}
                <div className="grid grid-cols-[minmax(180px,2fr)_minmax(140px,1.5fr)_100px_minmax(120px,1.2fr)_minmax(160px,1.5fr)_156px] gap-4 px-6 py-3 border-b border-[#E2E8F0] bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 items-center">
                  <span>Certificate ID</span>
                  <span>Holder / Recipient</span>
                  <span>Status</span>
                  <span>Registration</span>
                  <span>Blockchain Ledger</span>
                  <span className="text-right">Actions</span>
                </div>

                {/* Data Rows */}
                <div className="divide-y divide-[#E2E8F0] text-xs">
                  {pagedRevocations.map((cert) => (
                    <div
                      key={cert.certificateId}
                      className="grid grid-cols-[minmax(180px,2fr)_minmax(140px,1.5fr)_100px_minmax(120px,1.2fr)_minmax(160px,1.5fr)_156px] items-center gap-4 px-6 py-3.5 hover:bg-slate-50/70 transition-colors"
                    >
                      {/* Certificate ID */}
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-red-200 bg-red-50 text-red-600">
                          <ShieldOff className="size-3.5 shrink-0" aria-hidden="true" />
                        </div>
                        <Link
                          to={`/certificates/${encodeURIComponent(cert.certificateId)}`}
                          className="font-mono font-semibold text-xs text-[#040F25] hover:text-[#007EA7] truncate text-left"
                          title={cert.certificateId}
                        >
                          {cert.certificateId}
                        </Link>
                      </div>

                      {/* Recipient */}
                      <span className="font-medium text-slate-800 truncate">
                        {cert.recipientName || "—"}
                      </span>

                      {/* Status */}
                      <div className="shrink-0">
                        <StatusBadge variant="revoked" label="REVOKED" showDot />
                      </div>

                      {/* Registered Date */}
                      <span className="text-slate-500 font-mono text-[11px] whitespace-nowrap shrink-0">
                        {formatDate(cert.registeredAt)}
                      </span>

                      {/* Blockchain Info / Database Info */}
                      <div className="flex items-center gap-2 min-w-0">
                        {cert.txHash ? (
                          <>
                            <div className="font-mono text-[11px] text-slate-700 truncate">
                              {truncateHex(cert.txHash, 8, 4)}
                            </div>
                            <button
                              type="button"
                              onClick={() => copyTx(cert.txHash!)}
                              className="text-slate-400 hover:text-[#007EA7] p-0.5 shrink-0"
                              title="Copy Transaction Hash"
                            >
                              {copiedTx === cert.txHash ? (
                                <Check className="size-3 text-emerald-600" />
                              ) : (
                                <Copy className="size-3" />
                              )}
                            </button>
                            {cert.blockNumber !== undefined && (
                              <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                #{cert.blockNumber}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-[11px] font-mono text-slate-400">
                            SQLite DB
                          </span>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex items-center justify-end gap-1.5 shrink-0">
                        <Button
                          asChild
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-[11px] font-medium text-slate-600 hover:text-[#007EA7] whitespace-nowrap shrink-0"
                          title="View Certificate Details"
                        >
                          <Link to={`/certificates/${encodeURIComponent(cert.certificateId)}`}>
                            <Eye className="size-3 mr-1 shrink-0" aria-hidden="true" />
                            Details
                          </Link>
                        </Button>

                        <Button
                          asChild
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-[11px] font-medium text-slate-600 hover:text-[#007EA7] whitespace-nowrap shrink-0"
                          title="Verify Certificate Status"
                        >
                          <Link to="/verify">
                            <ShieldCheck className="size-3 mr-1 shrink-0" aria-hidden="true" />
                            Verify
                          </Link>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Mobile Card Representation */}
            <div className="block md:hidden divide-y divide-[#E2E8F0]">
              {pagedRevocations.map((cert) => (
                <div key={cert.certificateId} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600">
                        <ShieldOff className="size-4" />
                      </div>
                      <Link
                        to={`/certificates/${encodeURIComponent(cert.certificateId)}`}
                        className="text-left font-mono font-semibold text-xs text-[#040F25] hover:text-[#007EA7] truncate"
                      >
                        {cert.certificateId}
                      </Link>
                    </div>
                    <StatusBadge variant="revoked" label="REVOKED" showDot />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50/70 p-2.5 rounded-lg border border-[#E2E8F0]">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Recipient
                      </span>
                      <span className="text-slate-800 font-medium truncate block">
                        {cert.recipientName || "—"}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Registered
                      </span>
                      <span className="text-slate-600 font-mono text-[11px] block">
                        {formatDate(cert.registeredAt)}
                      </span>
                    </div>

                    <div className="col-span-2">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Record Source
                      </span>
                      <span className="font-mono text-[11px] text-slate-700 truncate block">
                        {cert.txHash || "Centralized SQLite DB"}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="flex-1 h-8 text-xs border-[#E2E8F0]"
                    >
                      <Link to={`/certificates/${encodeURIComponent(cert.certificateId)}`}>
                        <Eye className="size-3.5 mr-1" />
                        Details
                      </Link>
                    </Button>

                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="flex-1 h-8 text-xs border-[#E2E8F0]"
                    >
                      <Link to="/verify">
                        <ShieldCheck className="size-3.5 mr-1" />
                        Verify
                      </Link>
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination Footer if multiple pages exist */}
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
                    onClick={() => handlePageChange(page - 1)}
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
                    onClick={() => handlePageChange(page + 1)}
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
