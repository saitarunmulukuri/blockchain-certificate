/**
 * CertificateManagementView.tsx
 *
 * Production-grade Certificate Management view used by both:
 *  - /admin/certificates (ADMIN)
 *  - /issuer/certificates (ISSUER)
 *
 * Designed in Sentinel-style enterprise SaaS aesthetics:
 *  - Workspace: #F8FAFC
 *  - Cards & Table: #FFFFFF
 *  - Primary: #007EA7
 *  - Dark: #040F25
 *  - Borders: #E2E8F0
 *  - Typography: Inter
 */
import { useState, useEffect, useMemo, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  Search,
  RefreshCw,
  FilePlus,
  ShieldCheck,
  ShieldOff,
  Eye,
  CheckCircle2,
  AlertCircle,
  FileText,
  ChevronLeft,
  ChevronRight,
  FilterX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { TableSkeleton } from "@/components/dashboard/LoadingSkeletons";
import { ErrorState } from "@/components/dashboard/ErrorState";
import { RevokeConfirmDialog } from "./RevokeConfirmDialog";
import { useCertificates } from "@/hooks/useCertificates";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useApi } from "@/hooks/useApi";
import { formatDate, truncateHex } from "@/lib/utils";
import type { CertificateListItem, User } from "@/types";

interface CertificateManagementViewProps {
  role: "ADMIN" | "ISSUER";
}

type StatusFilterOption = "ALL" | "VALID" | "REVOKED";
type MethodFilterOption = "ALL" | "BLOCKCHAIN" | "DATABASE";
type DateFilterOption = "ALL" | "7D" | "30D" | "90D";

const PAGE_SIZE = 25;

export function CertificateManagementView({ role }: CertificateManagementViewProps) {
  const { user } = useAuth();
  const toast = useToast();
  const { get } = useApi();
  const isAdmin = role === "ADMIN";

  // ── Filters & Search State ──────────────────────────────
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilterOption>("ALL");
  const [methodFilter, setMethodFilter] = useState<MethodFilterOption>("ALL");
  const [issuerFilter, setIssuerFilter] = useState<string>("ALL"); // "ALL" or userId string
  const [dateFilter, setDateFilter] = useState<DateFilterOption>("ALL");
  const [page, setPage] = useState(0);

  // Modal inspection states
  const [revokeTargetCertId, setRevokeTargetCertId] = useState<string | null>(null);
  const [revokeTargetCert, setRevokeTargetCert] = useState<CertificateListItem | null>(null);
  const [isRevokeOpen, setIsRevokeOpen] = useState(false);

  // ── Admin: Fetch Real Issuers for Issuer Filter ─────────
  const [issuersList, setIssuersList] = useState<User[]>([]);
  const [isLoadingIssuers, setIsLoadingIssuers] = useState(false);

  const fetchIssuers = useCallback(async () => {
    if (!isAdmin) return;
    setIsLoadingIssuers(true);
    try {
      const res = await get<{ users: User[]; total: number }>("/api/admin/users");
      if (res.success) {
        const userList = Array.isArray(res.data?.users) ? res.data.users : [];
        setIssuersList(userList.filter((u) => u.role === "ISSUER"));
      }
    } catch {
      // Gracefully ignore if unable to load issuers list
    } finally {
      setIsLoadingIssuers(false);
    }
  }, [get, isAdmin]);

  useEffect(() => {
    fetchIssuers();
  }, [fetchIssuers]);

  // ── Certificates Data Fetching ──────────────────────────
  const selectedIssuerUserId =
    isAdmin && issuerFilter !== "ALL" ? Number(issuerFilter) : undefined;

  const {
    certificates,
    total,
    isLoading,
    error,
    refresh,
    fetchPage,
    resetPage,
  } = useCertificates(PAGE_SIZE, page * PAGE_SIZE, selectedIssuerUserId);

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    fetchPage(PAGE_SIZE, newPage * PAGE_SIZE);
  };

  const handleIssuerFilterChange = (newIssuer: string) => {
    setIssuerFilter(newIssuer);
    setPage(0);
    resetPage();
  };

  // ── Client-Side Filtering (Search, Status, Date) ────────
  const filteredCertificates = useMemo(() => {
    let list = certificates;

    // Status filter
    if (statusFilter === "VALID") {
      list = list.filter((c) => !c.isRevoked);
    } else if (statusFilter === "REVOKED") {
      list = list.filter((c) => c.isRevoked);
    }

    // Method filter
    if (methodFilter === "BLOCKCHAIN") {
      list = list.filter((c) => c.verificationMethod === "BLOCKCHAIN" || !c.verificationMethod);
    } else if (methodFilter === "DATABASE") {
      list = list.filter((c) => c.verificationMethod === "DATABASE");
    }

    // Date filter
    if (dateFilter !== "ALL") {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      let daysCutoff = 0;
      if (dateFilter === "7D") daysCutoff = 7;
      else if (dateFilter === "30D") daysCutoff = 30;
      else if (dateFilter === "90D") daysCutoff = 90;

      if (daysCutoff > 0) {
        const threshold = now - daysCutoff * dayMs;
        list = list.filter((c) => {
          const timestamp = new Date(c.registeredAt).getTime();
          return !Number.isNaN(timestamp) && timestamp >= threshold;
        });
      }
    }

    // Text search (Certificate ID, Recipient, Issuer username/address, SHA-256 hash)
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.certificateId.toLowerCase().includes(q) ||
          (c.recipientName && c.recipientName.toLowerCase().includes(q)) ||
          (c.originalFilename && c.originalFilename.toLowerCase().includes(q)) ||
          (c.issuerUsername && c.issuerUsername.toLowerCase().includes(q)) ||
          c.sha256Hex.toLowerCase().includes(q)
      );
    }

    return list;
  }, [certificates, statusFilter, methodFilter, dateFilter, search]);

  // ── Metrics & Stats ─────────────────────────────────────
  // Real Authoritative Counts
  const validCount = useMemo(
    () => certificates.filter((c) => !c.isRevoked).length,
    [certificates]
  );
  const revokedCount = useMemo(
    () => certificates.filter((c) => c.isRevoked).length,
    [certificates]
  );

  const totalPages = Math.ceil(total / PAGE_SIZE);

  const handleOpenRevoke = (cert: CertificateListItem | string) => {
    if (typeof cert === "string") {
      const found = certificates.find((c) => c.certificateId === cert) || null;
      setRevokeTargetCert(found);
      setRevokeTargetCertId(cert);
    } else {
      setRevokeTargetCert(cert);
      setRevokeTargetCertId(cert.certificateId);
    }
    setIsRevokeOpen(true);
  };

  const handleRevokeSuccess = (result?: {
    certificateId: string;
    txHash: string;
    blockNumber: number;
    revokedAt: string;
  }) => {
    const certId = result?.certificateId || revokeTargetCertId || "Certificate";
    const txSnippet = result?.txHash
      ? ` (tx: ${truncateHex(result.txHash, 10, 6)} in block #${result.blockNumber})`
      : "";
    toast.success(`${certId} was successfully revoked on the blockchain${txSnippet}.`);
    refresh();
  };

  const hasActiveFilters =
    search.trim() !== "" ||
    statusFilter !== "ALL" ||
    methodFilter !== "ALL" ||
    issuerFilter !== "ALL" ||
    dateFilter !== "ALL";

  const clearAllFilters = () => {
    setSearch("");
    setStatusFilter("ALL");
    setMethodFilter("ALL");
    setIssuerFilter("ALL");
    setDateFilter("ALL");
  };

  return (
    <div className="w-full flex flex-col gap-6">

      {/* ── Page Header ──────────────────────────────────────── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[#E2E8F0] pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#040F25]">
            {isAdmin ? "Certificate Management" : "My Certificates"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {isAdmin
              ? "Manage registered certificates and their blockchain verification records."
              : "Manage certificates issued by your account."}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={isLoading}
            className="h-9 border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50"
            aria-label="Refresh certificates list"
          >
            <RefreshCw
              className={`size-3.5 mr-1.5 ${isLoading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>

          {isAdmin ? (
            <Button
              asChild
              size="sm"
              className="h-9 bg-[#007EA7] text-white hover:bg-[#006687]"
            >
              <Link to="/verify">
                <ShieldCheck className="size-3.5 mr-1.5" />
                Verify Certificate
              </Link>
            </Button>
          ) : (
            <Button
              asChild
              size="sm"
              className="h-9 bg-[#007EA7] text-white hover:bg-[#006687]"
            >
              <Link to="/issuer/register">
                <FilePlus className="size-3.5 mr-1.5" />
                Register Certificate
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* ── Compact Summary Area ─────────────────────────────── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {/* Metric 1: Total / Total Issued */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {isAdmin ? "Total Certificates" : "Total Issued"}
            </span>
            <div className="flex size-7 items-center justify-center rounded-md bg-slate-100 text-slate-600">
              <FileText className="size-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold text-[#040F25]">
              {isLoading ? "—" : total.toLocaleString()}
            </span>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {isAdmin ? "System-wide registered records" : "Registered by your account"}
            </p>
          </div>
        </div>

        {/* Metric 2: Valid / Active */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {isAdmin ? "Valid" : "Active"}
            </span>
            <div className="flex size-7 items-center justify-center rounded-md bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="size-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold text-emerald-600">
              {isLoading ? "—" : validCount.toLocaleString()}
            </span>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Active & verified on ledger
            </p>
          </div>
        </div>

        {/* Metric 3: Revoked */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Revoked
            </span>
            <div className="flex size-7 items-center justify-center rounded-md bg-red-50 text-red-600">
              <ShieldOff className="size-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold text-red-600">
              {isLoading ? "—" : revokedCount.toLocaleString()}
            </span>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Permanently revoked certificates
            </p>
          </div>
        </div>
      </div>

      {/* ── Toolbar Area ──────────────────────────────────────── */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search
              className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isAdmin
                  ? "Search by ID, recipient, issuer, hash…"
                  : "Search by ID, recipient, hash…"
              }
              className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-slate-50 pl-8 pr-3 text-xs text-[#040F25] placeholder:text-slate-400 focus:border-[#007EA7] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#007EA7]/30"
              aria-label="Search certificates"
            />
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-medium text-slate-500 mr-1 hidden lg:inline">
              Status:
            </span>
            {(["ALL", "VALID", "REVOKED"] as StatusFilterOption[]).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  statusFilter === status
                    ? "bg-[#007EA7] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
                aria-pressed={statusFilter === status}
              >
                {status === "ALL" ? "All" : status === "VALID" ? "Valid" : "Revoked"}
              </button>
            ))}
          </div>

          {/* Method Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 hidden xl:inline">
              Method:
            </span>
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as MethodFilterOption)}
              className="h-8 rounded-md border border-[#E2E8F0] bg-slate-50 px-2.5 text-xs text-[#040F25] focus:border-[#007EA7] focus:bg-white focus:outline-none"
              aria-label="Filter certificates by verification method"
            >
              <option value="ALL">All Methods</option>
              <option value="BLOCKCHAIN">Blockchain</option>
              <option value="DATABASE">Database</option>
            </select>
          </div>

          {/* Issuer Filter — ADMIN ONLY */}
          {isAdmin && (
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500 hidden xl:inline">
                Issuer:
              </span>
              <select
                value={issuerFilter}
                onChange={(e) => handleIssuerFilterChange(e.target.value)}
                disabled={isLoadingIssuers}
                className="h-8 rounded-md border border-[#E2E8F0] bg-slate-50 px-2.5 text-xs text-[#040F25] focus:border-[#007EA7] focus:bg-white focus:outline-none"
                aria-label="Filter certificates by issuer"
              >
                <option value="ALL">All Issuers</option>
                {issuersList.map((iss) => (
                  <option key={iss.id} value={String(iss.id)}>
                    {iss.username} (ID: {iss.id})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Date Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 hidden xl:inline">
              Date:
            </span>
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as DateFilterOption)}
              className="h-8 rounded-md border border-[#E2E8F0] bg-slate-50 px-2.5 text-xs text-[#040F25] focus:border-[#007EA7] focus:bg-white focus:outline-none"
              aria-label="Filter certificates by date"
            >
              <option value="ALL">All Time</option>
              <option value="7D">Last 7 Days</option>
              <option value="30D">Last 30 Days</option>
              <option value="90D">Last 90 Days</option>
            </select>
          </div>
        </div>

        {/* Clear Filters Button */}
        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearAllFilters}
            className="h-8 text-xs text-slate-500 hover:text-[#007EA7] self-end sm:self-auto"
          >
            <FilterX className="size-3.5 mr-1" />
            Clear filters
          </Button>
        )}
      </div>

      {/* ── Table Container ──────────────────────────────────── */}
      <div className="w-full rounded-xl border border-[#E2E8F0] bg-white shadow-sm overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={8} columns={isAdmin ? 7 : 6} />
        ) : error ? (
          <ErrorState message="Unable to load certificates." onRetry={refresh} />
        ) : filteredCertificates.length === 0 ? (
          /* Empty States */
          <div className="flex flex-col items-center justify-center gap-3 py-16 px-4 text-center">
            <div className="flex size-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
              <FileText className="size-6" />
            </div>

            {hasActiveFilters ? (
              <>
                <p className="text-sm font-semibold text-[#040F25]">
                  No matching certificates found
                </p>
                <p className="text-xs text-slate-500 max-w-sm">
                  We couldn't find any certificates matching your current filter or search criteria.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={clearAllFilters}
                  className="mt-2 text-xs"
                >
                  Clear Filters
                </Button>
              </>
            ) : isAdmin ? (
              <>
                <p className="text-sm font-semibold text-[#040F25]">
                  No certificates registered yet.
                </p>
                <p className="text-xs text-slate-500 max-w-sm">
                  Certificates registered on the blockchain across the system will appear here.
                </p>
                <Button asChild size="sm" className="mt-2 text-xs bg-[#007EA7] hover:bg-[#006687]">
                  <Link to="/verify">Verify a Certificate</Link>
                </Button>
              </>
            ) : (
              <>
                <p className="text-sm font-semibold text-[#040F25]">
                  You haven't registered any certificates yet.
                </p>
                <p className="text-xs text-slate-500 max-w-sm">
                  Register your first document to compute its SHA-256 fingerprint and record it on the blockchain.
                </p>
                <Button asChild size="sm" className="mt-2 text-xs bg-[#007EA7] hover:bg-[#006687]">
                  <Link to="/issuer/register">Register Certificate</Link>
                </Button>
              </>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table View (visible on md+) */}
            <div className="hidden md:block overflow-x-auto">
              <div className={isAdmin ? "min-w-[1040px]" : "min-w-[940px]"}>
                {/* Table Header */}
                <div
                  className={`grid items-center border-b border-[#E2E8F0] bg-slate-50/70 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 gap-3 ${
                    isAdmin
                      ? "grid-cols-[minmax(180px,2fr)_minmax(140px,1.4fr)_minmax(120px,1.2fr)_110px_125px_125px_220px]"
                      : "grid-cols-[minmax(200px,2fr)_minmax(160px,1.6fr)_110px_125px_125px_220px]"
                  }`}
                >
                  <span>Certificate ID</span>
                  <span>Recipient</span>
                  {isAdmin && <span>Issuer</span>}
                  <span>Status</span>
                  <span>Registered</span>
                  <span>Record / Ledger</span>
                  <span className="text-right">Actions</span>
                </div>

                {/* Table Rows */}
                <div className="divide-y divide-[#E2E8F0]">
                  {filteredCertificates.map((cert) => {
                    const isCertRevoked = cert.isRevoked;
                    const canUserRevokeCert =
                      !isCertRevoked &&
                      (isAdmin ||
                        (user?.role === "ISSUER" &&
                          cert.issuerUserId !== null &&
                          cert.issuerUserId === user?.id));

                    return (
                      <div
                        key={cert.certificateId}
                        className={`grid items-center gap-3 px-4 py-3.5 text-xs hover:bg-slate-50/50 transition-colors ${
                          isAdmin
                            ? "grid-cols-[minmax(180px,2fr)_minmax(140px,1.4fr)_minmax(120px,1.2fr)_110px_125px_125px_220px]"
                            : "grid-cols-[minmax(200px,2fr)_minmax(160px,1.6fr)_110px_125px_125px_220px]"
                        }`}
                      >
                        {/* Certificate ID */}
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-[#E2E8F0] bg-slate-50">
                            <FileText className="size-3.5 text-slate-500" aria-hidden="true" />
                          </div>
                          <Link
                            to={`/certificates/${encodeURIComponent(cert.certificateId)}`}
                            className="truncate font-mono font-medium text-[#040F25] hover:text-[#007EA7] text-left transition-colors"
                            title={cert.certificateId}
                          >
                            {cert.certificateId}
                          </Link>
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

                        {/* Recipient */}
                        <span className="truncate text-slate-700 font-medium">
                          {cert.recipientName || "—"}
                        </span>

                        {/* Issuer (Admin only) */}
                        {isAdmin && (
                          <span className="truncate text-slate-600">
                            {cert.issuerUsername ||
                              (cert.issuerUserId ? `Issuer #${cert.issuerUserId}` : "System Admin")}
                          </span>
                        )}

                        {/* Status */}
                        <div className="shrink-0">
                          <StatusBadge
                            variant={isCertRevoked ? "revoked" : "active"}
                            label={isCertRevoked ? "REVOKED" : "VALID"}
                            showDot
                          />
                        </div>

                        {/* Registered Date */}
                        <span className="text-slate-500 font-mono text-[11px] whitespace-nowrap shrink-0">
                          {formatDate(cert.registeredAt)}
                        </span>

                        {/* Record / Ledger Status */}
                        <div className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
                          {cert.verificationMethod === "DATABASE" ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 shrink-0">
                              <CheckCircle2 className="size-3 text-sky-600 shrink-0" aria-hidden="true" />
                              SQLite DB
                            </span>
                          ) : cert.chainStatus === "NOT_ON_CURRENT_CHAIN" ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 shrink-0">
                              <AlertCircle className="size-3 shrink-0" aria-hidden="true" />
                              Unconfirmed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 shrink-0">
                              <CheckCircle2 className="size-3 text-emerald-600 shrink-0" aria-hidden="true" />
                              Confirmed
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
                              View
                            </Link>
                          </Button>

                          <Button
                            asChild
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-[11px] font-medium text-slate-600 hover:text-[#007EA7] whitespace-nowrap shrink-0"
                            title="Verify Certificate on Blockchain"
                          >
                            <Link to="/verify">
                              <ShieldCheck className="size-3 mr-1 shrink-0" aria-hidden="true" />
                              Verify
                            </Link>
                          </Button>

                          {/* Revoke action — active certs, ISSUER (own certs) or ADMIN */}
                          {canUserRevokeCert && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleOpenRevoke(cert)}
                              className="h-7 px-2 text-[11px] font-medium text-red-600 hover:bg-red-50 hover:text-red-700 whitespace-nowrap shrink-0"
                              title="Revoke Certificate"
                            >
                              <ShieldOff className="size-3 mr-1 shrink-0" aria-hidden="true" />
                              Revoke
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Mobile Card Representation (visible on < md) */}
            <div className="block md:hidden divide-y divide-[#E2E8F0]">
              {filteredCertificates.map((cert) => {
                const isCertRevoked = cert.isRevoked;
                const canUserRevokeCert =
                  !isCertRevoked &&
                  (isAdmin ||
                    (user?.role === "ISSUER" &&
                      cert.issuerUserId !== null &&
                      cert.issuerUserId === user?.id));

                return (
                  <div key={cert.certificateId} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-slate-50">
                          <FileText className="size-4 text-slate-500" />
                        </div>
                        <Link
                          to={`/certificates/${encodeURIComponent(cert.certificateId)}`}
                          className="text-left font-mono font-semibold text-xs text-[#040F25] hover:text-[#007EA7] truncate"
                        >
                          {cert.certificateId}
                        </Link>
                      </div>
                      <StatusBadge
                        variant={isCertRevoked ? "revoked" : "active"}
                        label={isCertRevoked ? "REVOKED" : "VALID"}
                        showDot
                      />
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

                      {isAdmin && (
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">
                            Issuer
                          </span>
                          <span className="text-slate-800 font-medium truncate block">
                            {cert.issuerUsername ||
                              (cert.issuerUserId ? `Issuer #${cert.issuerUserId}` : "Admin")}
                          </span>
                        </div>
                      )}

                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          Registered
                        </span>
                        <span className="text-slate-600 font-mono text-[11px] block">
                          {formatDate(cert.registeredAt)}
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          Record / Ledger
                        </span>
                        <span
                          className={`text-[11px] font-medium block ${
                            cert.verificationMethod === "DATABASE"
                              ? "text-sky-700"
                              : cert.chainStatus === "NOT_ON_CURRENT_CHAIN"
                              ? "text-amber-600"
                              : "text-emerald-700"
                          }`}
                        >
                          {cert.verificationMethod === "DATABASE"
                            ? "SQLite DB"
                            : cert.chainStatus === "NOT_ON_CURRENT_CHAIN"
                            ? "Unconfirmed"
                            : "Confirmed"}
                        </span>
                      </div>
                    </div>

                    {/* Mobile Card Actions */}
                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="flex-1 h-8 text-xs"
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
                        className="flex-1 h-8 text-xs"
                      >
                        <Link to="/verify">
                          <ShieldCheck className="size-3.5 mr-1" />
                          Verify
                        </Link>
                      </Button>

                      {canUserRevokeCert && (
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => handleOpenRevoke(cert)}
                          className="h-8 px-2.5 text-xs bg-red-600 hover:bg-red-700 text-white"
                          title="Revoke Certificate"
                        >
                          <ShieldOff className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ── Table Footer & Pagination ───────────────────────── */}
            <div className="flex flex-col sm:flex-row items-center justify-between border-t border-[#E2E8F0] px-4 py-3 gap-2 bg-slate-50/50">
              <p className="text-xs text-slate-500">
                Showing{" "}
                <span className="font-semibold text-[#040F25]">
                  {filteredCertificates.length}
                </span>{" "}
                of <span className="font-semibold text-[#040F25]">{total}</span>{" "}
                certificates
              </p>

              {totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handlePageChange(page - 1)}
                    disabled={page === 0 || isLoading}
                    className="h-8 text-xs"
                    aria-label="Go to previous page"
                  >
                    <ChevronLeft className="size-3.5 mr-1" />
                    Previous
                  </Button>

                  <span className="text-xs text-slate-600 px-2 font-medium">
                    Page {page + 1} of {totalPages}
                  </span>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handlePageChange(page + 1)}
                    disabled={page >= totalPages - 1 || isLoading}
                    className="h-8 text-xs"
                    aria-label="Go to next page"
                  >
                    Next
                    <ChevronRight className="size-3.5 ml-1" />
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* ── Revoke Confirmation Dialog ────────────────────────── */}
      <RevokeConfirmDialog
        certificateId={revokeTargetCert?.certificateId ?? revokeTargetCertId}
        recipientName={revokeTargetCert?.recipientName}
        issuerUsername={revokeTargetCert?.issuerUsername}
        status={revokeTargetCert?.isRevoked ? "REVOKED" : "VALID"}
        open={isRevokeOpen}
        onOpenChange={setIsRevokeOpen}
        onRevoked={handleRevokeSuccess}
      />
    </div>
  );
}
