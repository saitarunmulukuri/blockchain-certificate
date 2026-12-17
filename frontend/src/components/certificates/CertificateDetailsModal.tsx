/**
 * CertificateDetailsModal.tsx
 *
 * Enterprise details modal for inspecting registered certificates.
 * Fetches real authoritative data from GET /api/certificates/:id.
 *
 * Displays:
 *  - Certificate ID
 *  - Recipient
 *  - Issuer details (username, user ID, contract address)
 *  - Status (VALID / REVOKED)
 *  - Registration date & timestamps
 *  - SHA-256 fingerprint with one-click copy and feedback
 *  - Blockchain transaction records (txHash, blockNumber, on-chain state)
 *  - Off-chain document/file representation
 *  - Actions: Verify on Blockchain, Revoke (where allowed), Close
 *
 * Security: NEVER exposes private keys, JWT secrets, or internal credentials.
 */
import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  FileText,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
  ShieldOff,
  Database,
  Link2,
  Calendar,
  User,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/hooks/useApi";
import { formatDate, truncateHex, formatFileSize } from "@/lib/utils";
import type { CertificateDetail, UserRole } from "@/types";

interface CertificateDetailsModalProps {
  certificateId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userRole?: UserRole;
  currentUserId?: number;
  onRevokeRequested?: (certId: string) => void;
}

export function CertificateDetailsModal({
  certificateId,
  open,
  onOpenChange,
  userRole,
  currentUserId,
  onRevokeRequested,
}: CertificateDetailsModalProps) {
  const { get } = useApi();
  const [detail, setDetail] = useState<CertificateDetail | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Copy feedback state
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const copyToClipboard = (text: string, fieldName: string) => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => {
      setCopiedField(null);
    }, 2000);
  };

  const loadDetails = useCallback(async () => {
    if (!certificateId) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await get<CertificateDetail>(
        `/api/certificates/${encodeURIComponent(certificateId)}`
      );
      if (res.success) {
        setDetail(res.data);
      } else {
        setError(res.error.message || "Failed to load certificate details.");
      }
    } catch {
      setError("Unable to connect to the server. Please check your connection.");
    } finally {
      setIsLoading(false);
    }
  }, [certificateId, get]);

  useEffect(() => {
    if (open && certificateId) {
      loadDetails();
    } else {
      setDetail(null);
      setError(null);
      setCopiedField(null);
    }
  }, [open, certificateId, loadDetails]);

  if (!certificateId) return null;

  // Determine permissions
  const isDbCert =
    detail?.verificationMethod === "DATABASE" ||
    detail?.local?.verificationMethod === "DATABASE";
  const onChainExists = isDbCert ? true : (detail?.blockchain.exists ?? false);
  const isRevoked =
    (detail?.blockchain.revoked ?? false) ||
    (detail?.local as any)?.isRevoked === true;
  const isOwner =
    currentUserId !== undefined &&
    detail?.local?.issuerUserId !== null &&
    detail?.local?.issuerUserId === currentUserId;
  const canRevoke =
    !isRevoked &&
    onChainExists &&
    (userRole === "ADMIN" || (userRole === "ISSUER" && isOwner));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl bg-white border-[#E2E8F0] p-0 overflow-hidden max-h-[90vh] flex flex-col">
        {/* Modal Header */}
        <DialogHeader className="px-6 pt-5 pb-4 border-b border-[#E2E8F0] bg-slate-50/50">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#007EA7]">
                  Certificate Inspection
                </span>
                {detail && (
                  <StatusBadge
                    variant={isRevoked ? "revoked" : "active"}
                    label={isRevoked ? "REVOKED" : "VALID"}
                    showDot
                  />
                )}
              </div>
              <DialogTitle className="mt-1 text-lg font-bold font-mono text-[#040F25] break-all">
                {certificateId}
              </DialogTitle>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={loadDetails}
              disabled={isLoading}
              className="h-8 text-xs shrink-0"
            >
              <RefreshCw className={`size-3 mr-1.5 ${isLoading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </DialogHeader>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-20 w-full rounded-lg" />
              <Skeleton className="h-32 w-full rounded-lg" />
              <Skeleton className="h-32 w-full rounded-lg" />
            </div>
          ) : error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-center">
              <AlertTriangle className="size-6 text-red-600 mx-auto mb-2" aria-hidden="true" />
              <p className="text-sm font-semibold text-red-900">Unable to load details</p>
              <p className="text-xs text-red-700 mt-1">{error}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={loadDetails}
                className="mt-3 text-xs"
              >
                Try Again
              </Button>
            </div>
          ) : detail ? (
            <>
              {/* Top Overview Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {/* Recipient */}
                <div className="rounded-lg border border-[#E2E8F0] bg-slate-50/70 p-3">
                  <div className="flex items-center gap-1.5 text-slate-500 font-medium">
                    <User className="size-3.5 text-slate-400" aria-hidden="true" />
                    <span>Recipient</span>
                  </div>
                  <p className="mt-1 font-semibold text-[#040F25] text-sm">
                    {detail.local?.recipientName || "—"}
                  </p>
                </div>

                {/* Issuer */}
                <div className="rounded-lg border border-[#E2E8F0] bg-slate-50/70 p-3">
                  <div className="flex items-center gap-1.5 text-slate-500 font-medium">
                    <User className="size-3.5 text-slate-400" aria-hidden="true" />
                    <span>Issuer</span>
                  </div>
                  <div className="mt-1">
                    <p className="font-semibold text-[#040F25] text-sm">
                      {detail.local?.issuerUsername ||
                        (detail.local?.issuerUserId
                          ? `Issuer #${detail.local.issuerUserId}`
                          : "System Admin")}
                    </p>
                    {detail.blockchain.issuerAddress && (
                      <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                        Custodian: {truncateHex(detail.blockchain.issuerAddress, 10, 6)}
                      </p>
                    )}
                  </div>
                </div>

                {/* Registration Date */}
                <div className="rounded-lg border border-[#E2E8F0] bg-slate-50/70 p-3">
                  <div className="flex items-center gap-1.5 text-slate-500 font-medium">
                    <Calendar className="size-3.5 text-slate-400" aria-hidden="true" />
                    <span>Registered Date</span>
                  </div>
                  <p className="mt-1 font-semibold text-[#040F25]">
                    {detail.blockchain.registeredAt
                      ? formatDate(detail.blockchain.registeredAt)
                      : detail.local?.registeredAt
                      ? formatDate(detail.local.registeredAt)
                      : "—"}
                  </p>
                </div>

                {/* Blockchain State */}
                <div className="rounded-lg border border-[#E2E8F0] bg-slate-50/70 p-3">
                  <div className="flex items-center gap-1.5 text-slate-500 font-medium">
                    <Link2 className="size-3.5 text-[#007EA7]" aria-hidden="true" />
                    <span>Blockchain Status</span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    {onChainExists ? (
                      isRevoked ? (
                        <span className="font-semibold text-red-600 flex items-center gap-1">
                          <ShieldOff className="size-3.5" />
                          Revoked on Chain
                        </span>
                      ) : (
                        <span className="font-semibold text-emerald-600 flex items-center gap-1">
                          <ShieldCheck className="size-3.5" />
                          Confirmed on Chain
                        </span>
                      )
                    ) : (
                      <span className="font-semibold text-amber-600 flex items-center gap-1">
                        <AlertTriangle className="size-3.5" />
                        Not on Active Chain
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Cryptographic Hash Section */}
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                    Cryptographic Fingerprint (SHA-256)
                  </span>
                  {detail.local?.sha256Hex && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        copyToClipboard(detail.local!.sha256Hex, "sha256")
                      }
                      className="h-6 px-2 text-[11px] text-slate-500 hover:text-[#007EA7]"
                    >
                      {copiedField === "sha256" ? (
                        <>
                          <Check className="size-3 text-emerald-600 mr-1" />
                          <span className="text-emerald-600 font-semibold">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3 mr-1" />
                          Copy Hash
                        </>
                      )}
                    </Button>
                  )}
                </div>
                <div className="rounded border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] text-slate-800 break-all select-all">
                  {detail.local?.sha256Hex || "—"}
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Computed directly from the original document bytes. Immutable record on the blockchain.
                </p>
              </div>

              {/* Trusted Record Architecture Card (Blockchain or Conventional Database) */}
              <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50/70 border-b border-[#E2E8F0] flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#040F25]">
                    {isDbCert ? (
                      <Database className="size-3.5 text-[#007EA7]" />
                    ) : (
                      <Link2 className="size-3.5 text-[#007EA7]" />
                    )}
                    <span>{isDbCert ? "Conventional Database Record" : "Blockchain Proof"}</span>
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#007EA7]">
                    {isDbCert ? "Centralized Registry" : "Ledger Authoritative"}
                  </span>
                </div>
                <div className="divide-y divide-[#E2E8F0] text-xs">
                  {/* Verification Method */}
                  <div className="px-4 py-2.5 flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Verification Method</span>
                    <span className="font-semibold text-slate-800">
                      {isDbCert ? "Conventional Database" : "Blockchain"}
                    </span>
                  </div>

                  {/* Trusted Record */}
                  <div className="px-4 py-2.5 flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Trusted Record</span>
                    <span className="font-semibold text-slate-800">
                      {isDbCert ? "SQLite Database" : "Smart Contract"}
                    </span>
                  </div>

                  {/* Verification Source */}
                  <div className="px-4 py-2.5 flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Verification Source</span>
                    <span className="font-semibold text-slate-800">
                      {isDbCert ? "Centralized Database" : "Blockchain Ledger"}
                    </span>
                  </div>

                  {!isDbCert ? (
                    <>
                      {/* Transaction Hash */}
                      <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                        <span className="text-slate-500 font-medium shrink-0">Tx Hash</span>
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[11px] text-slate-800 truncate">
                            {detail.local?.txHash || "—"}
                          </span>
                          {detail.local?.txHash && (
                            <button
                              type="button"
                              onClick={() =>
                                copyToClipboard(detail.local!.txHash!, "txHash")
                              }
                              className="text-slate-400 hover:text-[#007EA7] transition-colors shrink-0"
                              title="Copy Transaction Hash"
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

                      {/* Block Number */}
                      <div className="px-4 py-2.5 flex items-center justify-between">
                        <span className="text-slate-500 font-medium">Block Number</span>
                        <span className="font-mono font-medium text-slate-800">
                          {detail.local?.blockNumber !== undefined
                            ? `#${detail.local.blockNumber}`
                            : "—"}
                        </span>
                      </div>

                      {/* On-Chain Existence */}
                      <div className="px-4 py-2.5 flex items-center justify-between">
                        <span className="text-slate-500 font-medium">Recorded on Ledger</span>
                        <span
                          className={`font-semibold ${
                            onChainExists ? "text-emerald-600" : "text-amber-600"
                          }`}
                        >
                          {onChainExists ? "Yes (Verified)" : "No"}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="px-4 py-2.5 flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Storage Architecture</span>
                      <span className="font-medium text-slate-800">
                        Centralized Relational SQLite
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Off-Chain Document Representation */}
              {detail.local && (
                <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50/70 border-b border-[#E2E8F0] flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#040F25]">
                      <Database className="size-3.5 text-slate-500" />
                      <span>Document Representation</span>
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Secure Off-Chain Storage
                    </span>
                  </div>
                  <div className="p-4 flex items-center gap-3">
                    <div className="size-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                      <FileText className="size-5 text-slate-600" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#040F25] truncate">
                        {detail.local.originalFilename}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {detail.local.mimeType} · {formatFileSize(detail.local.fileSizeBytes)}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Modal Footer Actions */}
        <DialogFooter className="px-6 py-4 border-t border-[#E2E8F0] bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="w-full sm:w-auto"
          >
            Close
          </Button>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            {canRevoke && onRevokeRequested && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => {
                  onOpenChange(false);
                  onRevokeRequested(certificateId);
                }}
                className="bg-red-600 text-white hover:bg-red-700"
              >
                <ShieldOff className="size-3.5 mr-1.5" />
                Revoke Certificate
              </Button>
            )}

            <Button
              asChild
              size="sm"
              className="bg-[#007EA7] text-white hover:bg-[#006687]"
            >
              <Link to="/verify">
                <ExternalLink className="size-3.5 mr-1.5" />
                Verify Certificate
              </Link>
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
