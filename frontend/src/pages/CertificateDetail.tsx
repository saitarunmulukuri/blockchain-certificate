/**
 * CertificateDetail.tsx
 *
 * Dedicated Certificate Inspection & Details page for CertVerify.
 * Accessible at:
 *   /certificates/:certificateId
 *   /certificates/:id
 *
 * Features:
 *  - Real authoritative data from GET /api/certificates/:id
 *  - Role-based access control (ADMIN: all certs; ISSUER: strictly own certs)
 *  - Clear lifecycle states: INITIAL, LOADING, SUCCESS, NOT_FOUND, ACCESS_DENIED, ERROR
 *  - Real blockchain ledger records (Tx Hash, Block Number, Contract State)
 *  - Cryptographic integrity (SHA-256 fingerprint with one-click copy & feedback)
 *  - Off-chain document metadata (Original filename, MIME type, file size)
 *  - Direct integration with shared RevokeConfirmDialog (prevents duplicate mutations)
 *  - Sentinel enterprise SaaS aesthetic (restrained, clean, white/slate, #007EA7)
 */

import { useState, useEffect, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import {
  ArrowLeft,
  Hash,
  Link2,
  Database,
  ShieldCheck,
  ShieldOff,
  RefreshCw,
  AlertTriangle,
  Copy,
  Check,
  ShieldAlert,
  FileQuestion,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { ErrorState } from "@/components/dashboard/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { RevokeConfirmDialog } from "@/components/certificates/RevokeConfirmDialog";
import { useApi } from "@/hooks/useApi";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { cn, formatDate, truncateHex, formatFileSize } from "@/lib/utils";
import type { CertificateDetail } from "@/types";

export default function CertificateDetailPage() {
  const params = useParams<{ certificateId?: string; id?: string }>();
  const certificateId = params.certificateId || params.id;

  const { get } = useApi();
  const { user } = useAuth();
  const toast = useToast();

  const [detail, setDetail] = useState<CertificateDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isNotFound, setIsNotFound] = useState(false);

  // Copy feedback state
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Revoke dialog state
  const [isRevokeDialogOpen, setIsRevokeDialogOpen] = useState(false);

  const copyToClipboard = (text: string, fieldName: string) => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const loadCertificate = useCallback(async () => {
    if (!certificateId) {
      setIsNotFound(true);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    setIsNotFound(false);

    try {
      const res = await get<CertificateDetail>(
        `/api/certificates/${encodeURIComponent(certificateId)}`
      );

      if (res.success) {
        setDetail(res.data);
      } else {
        if (
          res.error.status === 404 ||
          res.error.message.toLowerCase().includes("not found")
        ) {
          setIsNotFound(true);
        } else {
          setError(res.error.message || "Failed to load certificate details.");
        }
      }
    } catch {
      setError("Unable to connect to the server. Please check that the backend is running.");
    } finally {
      setIsLoading(false);
    }
  }, [certificateId, get]);

  useEffect(() => {
    loadCertificate();
  }, [loadCertificate]);

  // Back link based on user role
  const backLink = user?.role === "ADMIN" ? "/admin/certificates" : "/issuer/certificates";
  const backLabel = user?.role === "ADMIN" ? "All Certificates" : "My Certificates";

  // ── 1. LOADING STATE ──────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="w-full max-w-4xl mx-auto space-y-6">
        {/* Header Skeleton */}
        <div className="flex items-center justify-between pb-4 border-b border-[#E2E8F0]">
          <div className="space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-7 w-72" />
          </div>
          <Skeleton className="h-9 w-24 rounded-lg" />
        </div>

        {/* Content Skeleton Cards */}
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4 shadow-xs">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4 shadow-xs">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 shadow-xs">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    );
  }

  // ── 2. NOT FOUND STATE ────────────────────────────────────────────────────
  if (isNotFound) {
    return (
      <div className="w-full max-w-2xl mx-auto py-12">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center shadow-xs">
          <div className="flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-400 mx-auto mb-3.5">
            <FileQuestion className="size-6 text-slate-500" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-bold text-[#040F25]">Certificate Not Found</h2>
          <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            No certificate record with ID <code className="font-mono font-semibold text-slate-800">{certificateId}</code> was
            found on the blockchain ledger or in local records.
          </p>
          <div className="mt-5 flex items-center justify-center gap-2.5">
            <Button asChild size="sm" variant="outline" className="border-[#E2E8F0] text-xs">
              <Link to={backLink}>
                <ArrowLeft className="size-3.5 mr-1.5" />
                Back to {backLabel}
              </Link>
            </Button>
            <Button asChild size="sm" className="bg-[#007EA7] hover:bg-[#006A8E] text-white text-xs">
              <Link to="/verify">
                <ShieldCheck className="size-3.5 mr-1.5" />
                Verify a Document
              </Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // ── 3. ERROR STATE ────────────────────────────────────────────────────────
  if (error || !detail) {
    return (
      <div className="w-full max-w-2xl mx-auto py-8">
        <div className="mb-4">
          <Button asChild variant="ghost" size="sm" className="text-xs text-slate-600 hover:text-slate-900">
            <Link to={backLink}>
              <ArrowLeft className="size-3.5 mr-1.5" />
              Back to {backLabel}
            </Link>
          </Button>
        </div>
        <ErrorState
          message={error || "An unexpected error occurred while fetching certificate data."}
          onRetry={loadCertificate}
        />
      </div>
    );
  }

  // ── 4. RBAC OWNERSHIP CHECK (ISSUER Scoping) ─────────────────────────────
  const isOwner =
    detail.local?.issuerUserId !== null &&
    detail.local?.issuerUserId !== undefined &&
    user?.id !== undefined &&
    detail.local.issuerUserId === user.id;

  if (user?.role === "ISSUER" && !isOwner) {
    return (
      <div className="w-full max-w-2xl mx-auto py-12">
        <div className="rounded-xl border border-amber-200 bg-white p-8 text-center shadow-xs">
          <div className="flex size-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 mx-auto mb-3.5">
            <ShieldAlert className="size-6" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-bold text-[#040F25]">Access Denied</h2>
          <p className="mt-1 text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
            You do not have permission to view this certificate. In accordance with organizational access policies,
            issuers may only inspect certificates issued under their own account.
          </p>
          <div className="mt-5">
            <Button asChild size="sm" className="bg-[#007EA7] hover:bg-[#006A8E] text-white text-xs">
              <Link to="/issuer/certificates">
                <ArrowLeft className="size-3.5 mr-1.5" />
                Back to My Certificates
              </Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // ── 5. DERIVED VALUES & PERMISSIONS ──────────────────────────────────────
  const isDbCert =
    detail.verificationMethod === "DATABASE" ||
    detail.local?.verificationMethod === "DATABASE";
  const onChainExists = isDbCert ? true : detail.blockchain.exists;
  const isRevoked = detail.blockchain.revoked || (detail.local as any)?.isRevoked === true;

  const canRevoke =
    !isRevoked &&
    onChainExists &&
    (user?.role === "ADMIN" || (user?.role === "ISSUER" && isOwner));

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6 pb-12">
      {/* ── Page Navigation & Header ─────────────────────────── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[#E2E8F0] pb-5">
        <div>
          <Link
            to={backLink}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#007EA7] transition-colors mb-2"
          >
            <ArrowLeft className="size-3.5" />
            Back to {backLabel}
          </Link>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-[#040F25] break-all">
              {detail.certificateId}
            </h1>
            <StatusBadge
              variant={
                !isDbCert && detail.chainStatus === "NOT_ON_CURRENT_CHAIN"
                  ? "tampered"
                  : isRevoked
                  ? "revoked"
                  : "active"
              }
              label={
                !isDbCert && detail.chainStatus === "NOT_ON_CURRENT_CHAIN"
                  ? "UNCONFIRMED"
                  : isRevoked
                  ? "REVOKED"
                  : "VALID"
              }
              showDot
            />
            {isDbCert && (
              <span className="rounded bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700 border border-sky-200">
                DATABASE
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {isDbCert
              ? "Conventional centralized database registration details and off-chain document integrity records."
              : "Immutable blockchain registration details and off-chain document integrity records."}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadCertificate}
            className="h-9 border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50 text-xs shadow-xs"
          >
            <RefreshCw className="size-3.5 mr-1.5" />
            Refresh
          </Button>

          <Button
            asChild
            size="sm"
            className="h-9 bg-[#007EA7] text-white hover:bg-[#006687] text-xs font-semibold shadow-xs"
          >
            <Link to={`/verify?id=${encodeURIComponent(detail.certificateId)}`}>
              <ShieldCheck className="size-3.5 mr-1.5" />
              Verify Document
            </Link>
          </Button>
        </div>
      </div>

      {/* ── Chain Status Notice (Only for Blockchain If Hardhat Local Chain Reset) ── */}
      {!isDbCert && !onChainExists && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-900 flex items-start gap-3">
          <AlertTriangle className="size-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold text-amber-950">Record Not on Active Blockchain Node</p>
            <p className="text-amber-800 leading-relaxed text-[11px]">
              This certificate exists in local SQLite metadata, but was not found on the active Hardhat
              blockchain instance. This occurs when the local chain node is restarted without replaying past transactions.
            </p>
          </div>
        </div>
      )}

      {/* ── 2-Column Overview Cards ──────────────────────────── */}
      <div className="grid gap-6 grid-cols-1 md:grid-cols-2">
        {/* Card 1: Certificate Identity & Issuer */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-slate-50/60 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <User className="size-4 text-[#007EA7]" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#040F25]">
                Certificate Identity
              </h2>
            </div>
            <span className="text-[11px] font-medium text-slate-500">Holder & Issuer</span>
          </div>

          <div className="divide-y divide-[#E2E8F0] text-xs">
            <div className="flex items-center justify-between px-5 py-3">
              <span className="text-slate-500">Recipient / Holder</span>
              <span className="font-bold text-[#040F25]">
                {detail.local?.recipientName || "—"}
              </span>
            </div>

            <div className="flex items-center justify-between px-5 py-3">
              <span className="text-slate-500">Issuing Organization</span>
              <div className="text-right">
                <span className="font-semibold text-[#040F25] block">
                  {detail.local?.issuerUsername || "System Admin"}
                </span>
                {detail.local?.issuerUserId && (
                  <span className="text-[10px] text-slate-400 font-mono block">
                    Account ID #{detail.local.issuerUserId}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between px-5 py-3">
              <span className="text-slate-500">Registered On Ledger</span>
              <span className="font-mono text-slate-700">
                {detail.blockchain.registeredAt
                  ? formatDate(detail.blockchain.registeredAt)
                  : detail.local?.registeredAt
                  ? formatDate(detail.local.registeredAt)
                  : "—"}
              </span>
            </div>

            <div className="flex items-center justify-between px-5 py-3">
              <span className="text-slate-500">Current Standing</span>
              <div className="flex items-center gap-1.5">
                <span
                  className={cn(
                    "size-2 rounded-full",
                    isRevoked ? "bg-red-500" : "bg-emerald-500"
                  )}
                />
                <span
                  className={cn(
                    "font-semibold",
                    isRevoked ? "text-red-700" : "text-emerald-700"
                  )}
                >
                  {isRevoked ? "Revoked on Blockchain" : "Active & In Good Standing"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Document & Storage Metadata */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-slate-50/60 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Database className="size-4 text-[#007EA7]" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#040F25]">
                Document Metadata
              </h2>
            </div>
            <span className="text-[11px] font-medium text-slate-500">Off-chain File</span>
          </div>

          <div className="divide-y divide-[#E2E8F0] text-xs">
            <div className="flex items-center justify-between px-5 py-3">
              <span className="text-slate-500">Original Filename</span>
              <span className="font-medium text-[#040F25] truncate max-w-[200px]" title={detail.local?.originalFilename}>
                {detail.local?.originalFilename || "—"}
              </span>
            </div>

            <div className="flex items-center justify-between px-5 py-3">
              <span className="text-slate-500">MIME Type</span>
              <span className="font-mono text-[11px] text-slate-700">
                {detail.local?.mimeType || "application/pdf"}
              </span>
            </div>

            <div className="flex items-center justify-between px-5 py-3">
              <span className="text-slate-500">File Size</span>
              <span className="font-medium text-slate-700">
                {detail.local?.fileSizeBytes ? formatFileSize(detail.local.fileSizeBytes) : "—"}
              </span>
            </div>

            <div className="flex items-center justify-between px-5 py-3">
              <span className="text-slate-500">Storage Architecture</span>
              <span className="text-slate-600 text-[11px]">
                Off-chain Vault · SHA-256 Anchored
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Cryptographic Integrity Card ─────────────────────── */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-slate-50/60 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Hash className="size-4 text-[#007EA7]" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#040F25]">
              Cryptographic Integrity
            </h2>
          </div>
          <span className="text-[11px] font-mono text-slate-500">SHA-256 Digest</span>
        </div>

        <div className="p-5 space-y-3">
          <p className="text-xs text-slate-600 leading-relaxed">
            The cryptographic SHA-256 fingerprint generated from the uploaded document bytes. Any tampering or
            single-bit alteration of the document will produce a completely different digest and fail on-chain verification.
          </p>

          <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-[#E2E8F0] bg-slate-50/80 font-mono text-xs">
            <span className="text-[#040F25] break-all select-all font-semibold">
              {detail.local?.sha256Hex || "—"}
            </span>

            {detail.local?.sha256Hex && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => copyToClipboard(detail.local!.sha256Hex, "sha256")}
                className="h-7 px-2.5 text-[11px] shrink-0 bg-white border-[#E2E8F0] text-slate-700 hover:bg-slate-100"
              >
                {copiedField === "sha256" ? (
                  <>
                    <Check className="size-3 text-emerald-600 mr-1" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="size-3 mr-1 text-slate-500" />
                    Copy Hash
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* ── Record Architecture Card (Blockchain Ledger or Conventional Database) ── */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-slate-50/60 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {isDbCert ? (
              <Database className="size-4 text-[#007EA7]" />
            ) : (
              <Link2 className="size-4 text-[#007EA7]" />
            )}
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#040F25]">
              {isDbCert ? "Centralized Database Record" : "Blockchain Ledger Record"}
            </h2>
          </div>
          <span
            className={cn(
              "text-[11px] font-medium px-2 py-0.5 rounded border",
              isDbCert
                ? "text-sky-700 bg-sky-50 border-sky-200"
                : "text-emerald-700 bg-emerald-50 border-emerald-200"
            )}
          >
            {isDbCert ? "Centralized SQLite Record" : "Immutable Ledger Record"}
          </span>
        </div>

        <div className="divide-y divide-[#E2E8F0] text-xs">
          {/* Verification Method */}
          <div className="flex items-center justify-between px-5 py-3">
            <span className="text-slate-500">Verification Method</span>
            <span className="font-semibold text-[#040F25]">
              {isDbCert ? "Conventional Database" : "Blockchain"}
            </span>
          </div>

          {/* Trusted Record */}
          <div className="flex items-center justify-between px-5 py-3">
            <span className="text-slate-500">Trusted Record</span>
            <span className="font-semibold text-[#040F25]">
              {isDbCert ? "SQLite Database" : "Smart Contract"}
            </span>
          </div>

          {/* Verification Source */}
          <div className="flex items-center justify-between px-5 py-3">
            <span className="text-slate-500">Verification Source</span>
            <span className="font-semibold text-[#040F25]">
              {isDbCert ? "Centralized Database" : "Blockchain Ledger"}
            </span>
          </div>

          {/* Blockchain-specific fields: only rendered for blockchain certificates */}
          {!isDbCert ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between px-5 py-3 gap-2">
                <span className="text-slate-500">Transaction Hash</span>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-[11px] text-slate-800 truncate" title={detail.local?.txHash}>
                    {detail.local?.txHash ? truncateHex(detail.local.txHash, 14, 8) : "—"}
                  </span>
                  {detail.local?.txHash && (
                    <button
                      type="button"
                      onClick={() => copyToClipboard(detail.local!.txHash!, "txHash")}
                      className="text-slate-400 hover:text-[#007EA7] p-1"
                      title="Copy Full Transaction Hash"
                    >
                      {copiedField === "txHash" ? (
                        <Check className="size-3 text-emerald-600" />
                      ) : (
                        <Copy className="size-3" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between px-5 py-3">
                <span className="text-slate-500">Mined in Block</span>
                <span className="font-mono font-semibold text-slate-800">
                  #{detail.local?.blockNumber ?? "—"}
                </span>
              </div>

              {detail.blockchain.issuerAddress && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between px-5 py-3 gap-2">
                  <span className="text-slate-500">On-Chain Signer Address</span>
                  <span className="font-mono text-[11px] text-slate-800">
                    {truncateHex(detail.blockchain.issuerAddress, 10, 6)}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between px-5 py-3">
                <span className="text-slate-500">Ledger Verification Status</span>
                <span
                  className={cn(
                    "font-semibold",
                    onChainExists ? "text-emerald-700" : "text-amber-600"
                  )}
                >
                  {onChainExists ? "Confirmed on Ledger" : "Unconfirmed on Active Chain"}
                </span>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between px-5 py-3">
              <span className="text-slate-500">Database Record Status</span>
              <span className="font-semibold text-emerald-700">
                {isRevoked ? "Marked Revoked in SQLite" : "Active in Centralized SQLite"}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ── Page Bottom Action Bar ───────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
        <Button asChild variant="outline" size="sm" className="h-9 border-[#E2E8F0] text-xs text-slate-700">
          <Link to={backLink}>
            <ArrowLeft className="size-3.5 mr-1.5" />
            Back to {backLabel}
          </Link>
        </Button>

        <div className="flex items-center gap-2.5">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-9 border-[#E2E8F0] text-xs text-slate-700 hover:text-[#007EA7]"
          >
            <Link to={`/verify?id=${encodeURIComponent(detail.certificateId)}`}>
              <ShieldCheck className="size-3.5 mr-1.5" />
              Verify Certificate
            </Link>
          </Button>

          {canRevoke && (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => setIsRevokeDialogOpen(true)}
              className="h-9 text-xs bg-red-600 hover:bg-red-700 text-white shadow-xs"
            >
              <ShieldOff className="size-3.5 mr-1.5" />
              Revoke Certificate
            </Button>
          )}
        </div>
      </div>

      {/* ── Reusable Revoke Confirmation Dialog ───────────────── */}
      <RevokeConfirmDialog
        open={isRevokeDialogOpen}
        onOpenChange={setIsRevokeDialogOpen}
        certificateId={detail.certificateId}
        recipientName={detail.local?.recipientName || undefined}
        issuerUsername={detail.local?.issuerUsername || undefined}
        status={isRevoked ? "REVOKED" : "VALID"}
        onRevoked={(result) => {
          const blockSnippet = result?.blockNumber ? ` (Block #${result.blockNumber})` : "";
          toast.success(
            `Certificate '${detail.certificateId}' was permanently revoked on the blockchain${blockSnippet}.`
          );
          loadCertificate();
        }}
      />
    </div>
  );
}
