/**
 * VerifyCertificate.tsx
 *
 * Real Certificate Verification interface for CertVerify.
 * Verifies document authenticity and revocation status against the blockchain ledger.
 *
 * Clear Progression:
 *  UPLOAD → VERIFYING → RESULT
 *
 * Result States (Authoritative from Backend/Blockchain):
 *  - VALID: Matches registered fingerprint and currently active.
 *  - TAMPERED: Uploaded certificate does not match registered fingerprint.
 *  - REVOKED: Certificate is registered but has been revoked.
 *  - NOT FOUND: No corresponding registered certificate record was found.
 *
 * Visual Focus:
 *  - Verification result is the primary visual focus.
 *  - Grouped information hierarchy (no card overload).
 *  - Real backend SHA-256 with copy button and success feedback.
 *  - Clean, secondary document preview.
 *  - Result-dependent action buttons.
 */
import {
  useState,
  useRef,
  useEffect,
  type FormEvent,
  type DragEvent,
  type ChangeEvent,
} from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ShieldCheck,
  ShieldOff,
  AlertTriangle,
  FileQuestion,
  Upload,
  X,
  FileText,
  Copy,
  Check,
  RotateCcw,
  History,
  Hash,
  Eye,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { CertificateDetailsModal } from "@/components/certificates/CertificateDetailsModal";
import { useApi } from "@/hooks/useApi";
import { useAuth } from "@/contexts/AuthContext";
import { cn, formatFileSize, formatDate, truncateHex, computeFileSHA256 } from "@/lib/utils";
import { Certificate3D } from "@/components/certificate/Certificate3D";
import { MethodSelector } from "@/components/common/MethodSelector";
import type { VerifyResult, CertificateDetail, VerificationMethod } from "@/types";
import type { Certificate3DPhase } from "@/types/certificate3d";

const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
];
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export default function VerifyCertificate() {
  const [searchParams] = useSearchParams();
  const initialCertId = searchParams.get("id") || "";

  const { request, get } = useApi();
  const { user } = useAuth();

  // Form State
  const [verificationMethod, setVerificationMethod] = useState<VerificationMethod>("BLOCKCHAIN");
  const [certId, setCertId] = useState(initialCertId);
  const [file, setFile] = useState<File | null>(null);
  const [clientComputedHash, setClientComputedHash] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [verifyPhase, setVerifyPhase] = useState<Certificate3DPhase>("idle");
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Status & Error State
  const [isVerifying, setIsVerifying] = useState(false);
  const [certIdError, setCertIdError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  // Verification Result State
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [enrichedDetail, setEnrichedDetail] = useState<CertificateDetail | null>(null);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);

  // Copy Feedback State
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const copyToClipboard = (text: string, fieldName: string) => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

  // Synchronize dynamic URL search param (e.g. ?id=CERT-123 from history or links)
  useEffect(() => {
    const idParam = searchParams.get("id");
    if (idParam && idParam !== certId) {
      setCertId(idParam);
      setCertIdError(null);
    }
  }, [searchParams]);

  // Clean up Object URLs on unmount/replacement
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // Handle Drag & Drop
  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processSelectedFile(e.target.files[0]);
    }
  };

  const processSelectedFile = (selectedFile: File) => {
    setFileError(null);
    setGeneralError(null);

    if (!ALLOWED_MIME_TYPES.includes(selectedFile.type)) {
      setFileError("Unsupported file type. Please upload a PDF, PNG, JPEG, or WebP document.");
      return;
    }

    if (selectedFile.size > MAX_FILE_SIZE_BYTES) {
      setFileError("File too large. Maximum allowed file size is 10 MB.");
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    setFile(selectedFile);
    setPreviewUrl(URL.createObjectURL(selectedFile));
    setVerifyPhase("selected");
    setTimeout(() => setVerifyPhase("presenting"), 150);
  };

  const handleRemoveFile = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setFile(null);
    setClientComputedHash(null);
    setPreviewUrl(null);
    setFileError(null);
    setVerifyPhase("idle");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Validation
  const validate = (): boolean => {
    let isValid = true;
    setCertIdError(null);
    setFileError(null);

    const trimmed = certId.trim();
    if (!trimmed) {
      setCertIdError("Certificate ID is required.");
      isValid = false;
    } else if (/[\x00-\x1f\x7f\\]/.test(trimmed)) {
      setCertIdError("Certificate ID contains illegal characters.");
      isValid = false;
    }

    if (!file) {
      setFileError("A certificate document file is required for cryptographic verification.");
      isValid = false;
    }

    return isValid;
  };

  // Submit Verification — Real sequential state progression without fake delays
  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (isVerifying) return;
    if (!validate() || !file) return;

    setIsVerifying(true);
    setGeneralError(null);
    setResult(null);
    setEnrichedDetail(null);

    // Stage 1: Read document bytes
    setVerifyPhase("reading");
    let hash: string;
    try {
      // Stage 2: Real SHA-256 calculation via browser Web Crypto API
      setVerifyPhase("hashing");
      hash = await computeFileSHA256(file);
      setClientComputedHash(hash);
    } catch {
      setGeneralError("Failed to read and calculate the SHA-256 fingerprint of the selected document.");
      setVerifyPhase("error");
      setIsVerifying(false);
      return;
    }

    // Stage 3: Query trusted record (Blockchain ledger or Conventional Database)
    setVerifyPhase("blockchainPending");
    const formData = new FormData();
    formData.append("certificateId", certId.trim());
    formData.append("certificate", file);
    formData.append("verificationMethod", verificationMethod);

    try {
      const res = await request<VerifyResult>("/api/certificates/verify", {
        method: "POST",
        body: formData,
      });

      if (res.success) {
        setResult(res.data);
        if (res.data.status === "VALID") setVerifyPhase("valid");
        else if (res.data.status === "TAMPERED") setVerifyPhase("tampered");
        else if (res.data.status === "REVOKED") setVerifyPhase("revoked");
        else setVerifyPhase("not_found");

        // If certificate exists in trusted record, enrich with metadata (recipient, issuer, tx details)
        if (res.data.exists) {
          try {
            const detailRes = await get<CertificateDetail>(
              `/api/certificates/${encodeURIComponent(res.data.certificateId)}?method=${verificationMethod}`
            );
            if (detailRes.success) {
              setEnrichedDetail(detailRes.data);
            }
          } catch {
            // Gracefully proceed with verification data only
          }
        }
      } else {
        const errorMsg =
          (res as { success: false; error: { message: string } }).error?.message ||
          "Verification check failed. Please check the Certificate ID and file.";
        setGeneralError(errorMsg);
        setVerifyPhase("error");
      }
    } catch {
      setGeneralError(
        "Verification could not be completed. Unable to reach the CertVerify backend service. Please ensure the server is running and try again."
      );
      setVerifyPhase("error");
    } finally {
      setIsVerifying(false);
    }
  };

  const handleVerifyAnother = () => {
    setResult(null);
    setEnrichedDetail(null);
    handleRemoveFile();
    setCertId("");
    setCertIdError(null);
    setGeneralError(null);
  };

  const isImage = file && file.type.startsWith("image/");
  const isPdf = file && file.type === "application/pdf";

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* ── Page Header ────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#040F25]">
            Verify Certificate
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Cryptographically verify document authenticity and revocation status against the blockchain ledger.
          </p>
        </div>

        {(user?.role === "VERIFIER" || user?.role === "ADMIN") && (
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-9 border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50 self-start sm:self-auto text-xs"
          >
            <Link to="/verifier/history">
              <History className="size-3.5 mr-1.5 text-slate-500" />
              Verification History
            </Link>
          </Button>
        )}
      </div>

      {/* ── STAGE 1 & 2: UPLOAD & VERIFYING ─────────────────────── */}
      {!result && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E8F0] bg-slate-50/60 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-[#007EA7]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#040F25]">
                {isVerifying ? "Verifying Certificate…" : "Certificate Verification Input"}
              </h2>
            </div>
            <span className="text-[11px] text-slate-500">
              {verificationMethod === "DATABASE"
                ? "Centralized Database Audit"
                : "Authoritative On-Chain Check"}
            </span>
          </div>

          {isVerifying ? (
            /* VERIFYING State with Live 3D Certificate */
            <div className="p-8 text-center space-y-6 flex flex-col items-center">
              <div className="w-full max-w-sm">
                <Certificate3D
                  size="responsive"
                  phase={verifyPhase}
                  interactive={false}
                  showHash={true}
                  stageLabel={
                    verifyPhase === "reading"
                      ? "Reading certificate document…"
                      : verifyPhase === "hashing"
                      ? "Generating SHA-256 fingerprint…"
                      : verificationMethod === "DATABASE"
                      ? "Querying centralized database record…"
                      : "Checking blockchain record…"
                  }
                  data={{
                    certificateId: certId.trim() || "CERT-VERIFYING",
                    recipientName: file?.name || "Document Under Verification",
                    institutionName:
                      verificationMethod === "DATABASE"
                        ? "CertVerify Central Database"
                        : "CertVerify Ledger Authority",
                    sha256Hash: clientComputedHash,
                  }}
                />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[#040F25]">
                  {verifyPhase === "reading" && "Reading Document Bytes…"}
                  {verifyPhase === "hashing" && "Calculating SHA-256 Fingerprint…"}
                  {verifyPhase === "blockchainPending" &&
                    (verificationMethod === "DATABASE"
                      ? "Checking Centralized Database…"
                      : "Checking Blockchain Ledger…")}
                  {verifyPhase === "error" && "Verification Incomplete"}
                </h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {verifyPhase === "reading" && "Accessing file binary data from browser storage."}
                  {verifyPhase === "hashing" && "Executing cryptographic SHA-256 digest computation via Web Crypto."}
                  {verifyPhase === "blockchainPending" &&
                    (verificationMethod === "DATABASE"
                      ? "Querying conventional SQLite registry for trusted certificate fingerprint and revocation status."
                      : "Querying smart contract on Ethereum ledger for immutable fingerprint and revocation status.")}
                  {verifyPhase === "error" && "An infrastructure error occurred during the verification request."}
                </p>
              </div>
            </div>
          ) : (
            /* UPLOAD Form */
            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              {/* Verification Method Selector */}
              <MethodSelector
                value={verificationMethod}
                onChange={setVerificationMethod}
                label="Verification Method"
                disabled={isVerifying}
              />

              {/* Certificate ID Input */}
              <div className="space-y-1.5">
                <label
                  htmlFor="certificateId"
                  className="text-xs font-semibold text-slate-700 flex items-center justify-between"
                >
                  <span>Certificate ID <span className="text-red-500">*</span></span>
                  <span className="text-[11px] text-slate-400 font-normal">
                    Unique identifier assigned during registration
                  </span>
                </label>
                <input
                  id="certificateId"
                  type="text"
                  value={certId}
                  onChange={(e) => {
                    setCertId(e.target.value);
                    if (certIdError) setCertIdError(null);
                  }}
                  placeholder="e.g. CERT-2026-ENG-8492"
                  disabled={isVerifying}
                  className={cn(
                    "h-10 w-full rounded-lg border bg-white px-3.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 placeholder:font-sans focus:outline-none transition-colors",
                    certIdError
                      ? "border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-500"
                      : "border-[#E2E8F0] focus:border-[#007EA7] focus:ring-1 focus:ring-[#007EA7]"
                  )}
                />
                {certIdError && (
                  <p className="text-xs text-red-600 font-medium mt-1">{certIdError}</p>
                )}
              </div>

              {/* Document Upload Area */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-700 flex items-center justify-between">
                  <span>Certificate Document <span className="text-red-500">*</span></span>
                  <span className="text-[11px] text-slate-400 font-normal">
                    PDF, PNG, JPEG, WebP (Max 10 MB)
                  </span>
                </label>

                {!file ? (
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={cn(
                      "relative border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all",
                      isDragging
                        ? "border-[#007EA7] bg-[#007EA7]/5"
                        : "border-[#E2E8F0] hover:border-[#007EA7]/50 hover:bg-slate-50/50",
                      fileError && "border-red-300 bg-red-50/20"
                    )}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={ALLOWED_MIME_TYPES.join(",")}
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <div className="flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-500 mx-auto mb-3">
                      <Upload className="size-6 text-[#007EA7]" aria-hidden="true" />
                    </div>
                    <p className="text-sm font-semibold text-[#040F25]">
                      Click to browse or drag and drop certificate document
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Document bytes will be hashed with SHA-256 and verified against the smart contract.
                    </p>
                  </div>
                ) : (
                  /* Selected File & 3D Credential Preview Section */
                  <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/50 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-[#E2E8F0] bg-white">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#007EA7]/10 text-[#007EA7]">
                          <FileText className="size-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#040F25] truncate">
                            {file.name}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {file.type || "Document"} · {formatFileSize(file.size)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => fileInputRef.current?.click()}
                          className="h-8 px-2 text-xs text-slate-600 hover:text-[#007EA7]"
                        >
                          Change
                        </Button>
                        <button
                          type="button"
                          onClick={handleRemoveFile}
                          className="text-slate-400 hover:text-red-600 transition-colors p-1"
                          title="Remove file"
                        >
                          <X className="size-4" />
                        </button>
                      </div>
                    </div>

                    {/* 3D Certificate Credential Presentation */}
                    <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 flex flex-col items-center justify-center">
                      <div className="w-full max-w-sm">
                        <Certificate3D
                          size="responsive"
                          phase={verifyPhase}
                          interactive={true}
                          showHash={true}
                          data={{
                            certificateId: certId.trim() || "CERT-PENDING",
                            recipientName: file?.name || "Document Under Verification",
                            institutionName: "CertVerify Ledger Authority",
                            issueDate: "Awaiting Ledger Audit",
                            sha256Hash: clientComputedHash,
                          }}
                        />
                      </div>
                      <p className="text-[10px] text-slate-400 mt-2 font-mono">
                        Ready for SHA-256 fingerprinting and blockchain smart contract audit
                      </p>
                    </div>
                  </div>
                )}

                {fileError && (
                  <p className="text-xs text-red-600 font-medium">{fileError}</p>
                )}
              </div>

              {/* General Error Notice */}
              {generalError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-700 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="size-4 shrink-0 text-red-600 mt-0.5" />
                    <div>
                      <p className="font-semibold text-red-900">Verification could not be completed</p>
                      <p className="mt-0.5 text-red-700">{generalError}</p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleSubmit()}
                    className="h-8 border-red-300 bg-white hover:bg-red-50 text-red-700 text-xs shrink-0"
                  >
                    Retry
                  </Button>
                </div>
              )}

              {/* Form Actions */}
              <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0]">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleVerifyAnother}
                  disabled={!certId && !file}
                  className="h-9 border-[#E2E8F0] text-slate-600 hover:bg-slate-50 text-xs"
                >
                  <RotateCcw className="size-3.5 mr-1.5" />
                  Clear
                </Button>

                <Button
                  type="submit"
                  disabled={isVerifying || !certId.trim() || !file}
                  className="h-9 px-6 bg-[#007EA7] text-white hover:bg-[#006687] text-xs font-semibold shadow-sm min-w-[150px]"
                >
                  {isVerifying ? (
                    <>
                      <RefreshCw className="size-3.5 mr-1.5 animate-spin" aria-hidden="true" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="size-3.5 mr-1.5" />
                      <span>Verify Certificate</span>
                    </>
                  )}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* ── STAGE 3: VERIFICATION RESULT (PRIMARY VISUAL FOCUS) ───── */}
      {result && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-sm overflow-hidden animate-in fade-in duration-300">
          {/* 1. Result Status Header Banner */}
          <div
            className={cn(
              "px-6 py-6 border-b",
              result.status === "VALID" && "border-emerald-200 bg-emerald-50/80",
              result.status === "TAMPERED" && "border-amber-200 bg-amber-50/80",
              result.status === "REVOKED" && "border-red-200 bg-red-50/80",
              result.status === "NOT_FOUND" && "border-slate-300 bg-slate-100/90"
            )}
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div
                  className={cn(
                    "flex size-11 shrink-0 items-center justify-center rounded-full text-white mt-0.5 shadow-sm",
                    result.status === "VALID" && "bg-emerald-600",
                    result.status === "TAMPERED" && "bg-amber-600",
                    result.status === "REVOKED" && "bg-red-600",
                    result.status === "NOT_FOUND" && "bg-slate-500"
                  )}
                >
                  {result.status === "VALID" && <ShieldCheck className="size-6" />}
                  {result.status === "TAMPERED" && <AlertTriangle className="size-6" />}
                  {result.status === "REVOKED" && <ShieldOff className="size-6" />}
                  {result.status === "NOT_FOUND" && <FileQuestion className="size-6" />}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2
                      className={cn(
                        "text-xl font-bold tracking-tight",
                        result.status === "VALID" && "text-emerald-950",
                        result.status === "TAMPERED" && "text-amber-950",
                        result.status === "REVOKED" && "text-red-950",
                        result.status === "NOT_FOUND" && "text-slate-900"
                      )}
                    >
                      {result.status === "VALID" && "VALID"}
                      {result.status === "TAMPERED" && "TAMPERED"}
                      {result.status === "REVOKED" && "REVOKED"}
                      {result.status === "NOT_FOUND" && "NOT FOUND"}
                    </h2>

                    <StatusBadge
                      variant={
                        result.status === "VALID"
                          ? "valid"
                          : result.status === "REVOKED"
                          ? "revoked"
                          : result.status === "TAMPERED"
                          ? "tampered"
                          : "not_found"
                      }
                      label={result.status === "NOT_FOUND" ? "NOT FOUND" : result.status}
                      showDot
                    />
                  </div>

                  {/* Exact Supporting Explanations Required */}
                  <p
                    className={cn(
                      "text-xs leading-relaxed max-w-2xl font-medium",
                      result.status === "VALID" && "text-emerald-800",
                      result.status === "TAMPERED" && "text-amber-800",
                      result.status === "REVOKED" && "text-red-800",
                      result.status === "NOT_FOUND" && "text-slate-600"
                    )}
                  >
                    {result.status === "VALID" &&
                      (result.verificationMethod === "DATABASE"
                        ? "The uploaded certificate matches the registered fingerprint in the conventional database and is currently active."
                        : "The uploaded certificate matches the registered certificate fingerprint and is currently active.")}
                    {result.status === "TAMPERED" &&
                      (result.verificationMethod === "DATABASE"
                        ? "The uploaded certificate does not match the fingerprint registered in the conventional database for this Certificate ID."
                        : "The uploaded certificate does not match the fingerprint registered for this certificate ID.")}
                    {result.status === "REVOKED" &&
                      (result.verificationMethod === "DATABASE"
                        ? "This certificate is registered in the conventional database but has been marked as revoked."
                        : "This certificate is registered on the blockchain ledger but has been revoked.")}
                    {result.status === "NOT_FOUND" &&
                      (result.verificationMethod === "DATABASE"
                        ? "No corresponding registered certificate record was found in the conventional database. This indicates no record exists under this identifier, rather than cryptographic proof of forgery."
                        : "No corresponding registered certificate record was found on the blockchain ledger. This indicates no record exists under this identifier, rather than cryptographic proof of forgery.")}
                  </p>
                </div>
              </div>

              {/* Quick Top Actions */}
              <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto pt-1 sm:pt-0">
                {(result.status === "VALID" || result.status === "REVOKED") && enrichedDetail && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsDetailsModalOpen(true)}
                    className="h-8 text-xs border-slate-300 bg-white hover:bg-slate-50 text-slate-700 shadow-sm"
                  >
                    <Eye className="size-3.5 mr-1.5" />
                    View Certificate Details
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleVerifyAnother}
                  className="h-8 text-xs border-slate-300 bg-white hover:bg-slate-50 text-slate-700 shadow-sm"
                >
                  <RotateCcw className="size-3.5 mr-1.5" />
                  Verify Another
                </Button>
              </div>
            </div>
          </div>

          {/* 3D Certificate Credential Presentation with authoritative state */}
          <div className="p-6 border-b border-[#E2E8F0] bg-slate-50/40 flex flex-col items-center justify-center">
            <div className="w-full max-w-sm">
              <Certificate3D
                size="responsive"
                phase={
                  result.status === "VALID"
                    ? "valid"
                    : result.status === "TAMPERED"
                    ? "tampered"
                    : result.status === "REVOKED"
                    ? "revoked"
                    : "not_found"
                }
                interactive={true}
                data={{
                  certificateId: result.certificateId,
                  recipientName: enrichedDetail?.local?.recipientName || file?.name || "Certificate Holder",
                  programName: "Cryptographic Credential",
                  institutionName: enrichedDetail?.local?.issuerUsername
                    ? `${enrichedDetail.local.issuerUsername} Authority`
                    : "CertVerify Ledger Authority",
                  issueDate: enrichedDetail?.local?.createdAt
                    ? formatDate(enrichedDetail.local.createdAt)
                    : "Verified On Ledger",
                  sha256Hash: result.submittedHash,
                  txHash: enrichedDetail?.local?.txHash || undefined,
                  blockNumber: enrichedDetail?.local?.blockNumber || undefined,
                }}
              />
            </div>
          </div>

          {/* 2. Grouped Information Structure (Strong visual hierarchy, no card overload) */}
          <div className="p-6 space-y-6">
            {/* Group 1: Certificate Identity */}
            <div className="rounded-lg border border-[#E2E8F0] bg-slate-50/40 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Certificate Identity
              </h3>

              <div className="divide-y divide-[#E2E8F0]/70 text-xs">
                <div className="flex justify-between items-center py-2">
                  <span className="text-slate-500">Certificate ID</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#040F25]">
                      {result.certificateId}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(result.certificateId, "certId")}
                      className="text-slate-400 hover:text-[#007EA7] transition-colors p-0.5"
                      title="Copy Certificate ID"
                    >
                      {copiedField === "certId" ? (
                        <Check className="size-3 text-emerald-600" />
                      ) : (
                        <Copy className="size-3" />
                      )}
                    </button>
                  </div>
                </div>

                {enrichedDetail?.local?.recipientName && (
                  <div className="flex justify-between items-center py-2">
                    <span className="text-slate-500">Certificate Holder</span>
                    <span className="font-semibold text-slate-900">
                      {enrichedDetail.local.recipientName}
                    </span>
                  </div>
                )}

                {enrichedDetail?.local?.issuerUsername && (
                  <div className="flex justify-between items-center py-2">
                    <span className="text-slate-500">Issuer</span>
                    <span className="font-semibold text-slate-900">
                      {enrichedDetail.local.issuerUsername}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Group 2: Fingerprint (SHA-256) — with explicit comparison if TAMPERED */}
            {result.status === "TAMPERED" ? (
              <div className="rounded-lg border border-amber-300 bg-amber-50/70 p-4 space-y-3.5">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="size-4 text-amber-600 shrink-0" aria-hidden="true" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-950">
                    Cryptographic Fingerprint Mismatch
                  </h3>
                </div>
                <p className="text-xs text-amber-900 leading-relaxed">
                  The uploaded certificate document does not match the fingerprint registered in the blockchain ledger for this Certificate ID. The document contents may have been altered after issuance, or a different document was supplied.
                </p>

                {/* Submitted Document Hash */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                      Submitted Document Fingerprint (Computed)
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => copyToClipboard(result.submittedHash, "submitted-hash")}
                      className="h-6 px-2 text-[11px] text-slate-600 hover:text-[#007EA7]"
                    >
                      {copiedField === "submitted-hash" ? (
                        <>
                          <Check className="size-3 text-emerald-600 mr-1" />
                          <span className="text-emerald-600 font-semibold">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3 mr-1" />
                          Copy
                        </>
                      )}
                    </Button>
                  </div>
                  <div className="rounded-md border border-amber-200 bg-white p-2.5 font-mono text-xs text-amber-950 break-all select-all shadow-xs">
                    {result.submittedHash}
                  </div>
                </div>

                {/* Registered Ledger Hash if available */}
                {enrichedDetail?.local?.sha256Hex && (
                  <div className="space-y-1.5 pt-2 border-t border-amber-200/80">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <span className="size-2 rounded-full bg-[#007EA7] shrink-0" aria-hidden="true" />
                        Registered Ledger Fingerprint (Expected)
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          copyToClipboard(
                            enrichedDetail.local!.sha256Hex,
                            "registered-hash"
                          )
                        }
                        className="h-6 px-2 text-[11px] text-slate-600 hover:text-[#007EA7]"
                      >
                        {copiedField === "registered-hash" ? (
                          <>
                            <Check className="size-3 text-emerald-600 mr-1" />
                            <span className="text-emerald-600 font-semibold">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="size-3 mr-1" />
                            Copy
                          </>
                        )}
                      </Button>
                    </div>
                    <div className="rounded-md border border-slate-200 bg-white p-2.5 font-mono text-xs text-slate-900 break-all select-all shadow-xs">
                      {enrichedDetail.local.sha256Hex}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-lg border border-[#E2E8F0] bg-slate-50/40 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Hash className="size-3.5 text-[#007EA7]" />
                    SHA-256 Fingerprint
                  </h3>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => copyToClipboard(result.submittedHash, "hash")}
                    className="h-6 px-2 text-[11px] text-slate-600 hover:text-[#007EA7]"
                  >
                    {copiedField === "hash" ? (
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
                </div>

                {/* Full hash, monospace, readable, wraps on small screens */}
                <div className="rounded-md border border-slate-200 bg-white p-3 font-mono text-xs text-slate-900 break-all select-all leading-relaxed shadow-inner">
                  {result.submittedHash}
                </div>

                <p className="text-[11px] text-slate-500">
                  Authoritative SHA-256 cryptographic digest computed directly from uploaded certificate document bytes.
                </p>
              </div>
            )}

            {/* Group 3: Blockchain / Conventional Database Information */}
            <div className="rounded-lg border border-[#E2E8F0] bg-slate-50/40 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {result.verificationMethod === "DATABASE"
                  ? "Conventional Database & Registry Information"
                  : "Blockchain & Registration Information"}
              </h3>

              <div className="divide-y divide-[#E2E8F0]/70 text-xs">
                {/* Verification Method */}
                <div className="flex justify-between items-center py-2">
                  <span className="text-slate-500">Verification Method</span>
                  <span className="font-semibold text-slate-900">
                    {result.verificationMethod === "DATABASE"
                      ? "Conventional Database"
                      : "Blockchain"}
                  </span>
                </div>

                {/* Trusted Record */}
                <div className="flex justify-between items-center py-2">
                  <span className="text-slate-500">Trusted Record</span>
                  <span className="font-semibold text-slate-900">
                    {result.verificationMethod === "DATABASE"
                      ? "SQLite Database"
                      : "Smart Contract"}
                  </span>
                </div>

                {/* Verification Source */}
                <div className="flex justify-between items-center py-2">
                  <span className="text-slate-500">Verification Source</span>
                  <span className="font-semibold text-slate-900">
                    {result.verificationMethod === "DATABASE"
                      ? "Centralized Database"
                      : "Blockchain Ledger"}
                  </span>
                </div>

                {/* Current Status */}
                <div className="flex justify-between items-center py-2">
                  <span className="text-slate-500">Current Status</span>
                  <span className="font-semibold text-slate-900">
                    {result.status === "VALID" && <span className="text-emerald-700">Active</span>}
                    {result.status === "REVOKED" && <span className="text-red-700">Revoked</span>}
                    {result.status === "TAMPERED" && (
                      <span className="text-amber-700">Registered (Fingerprint Mismatch)</span>
                    )}
                    {result.status === "NOT_FOUND" && (
                      <span className="text-slate-600">
                        {result.verificationMethod === "DATABASE"
                          ? "Unregistered in Database"
                          : "Unregistered on Ledger"}
                      </span>
                    )}
                  </span>
                </div>

                {(result.registeredAt || enrichedDetail?.blockchain?.registeredAt || enrichedDetail?.local?.registeredAt) && (
                  <div className="flex justify-between items-center py-2">
                    <span className="text-slate-500">Registration Date</span>
                    <span className="font-mono text-slate-800">
                      {formatDate(
                        result.registeredAt ||
                          enrichedDetail?.blockchain?.registeredAt ||
                          enrichedDetail?.local?.registeredAt ||
                          ""
                      )}
                    </span>
                  </div>
                )}

                {/* Blockchain Transaction (Only for Blockchain) */}
                {result.verificationMethod !== "DATABASE" && enrichedDetail?.local?.txHash && (
                  <div className="flex justify-between items-center py-2">
                    <span className="text-slate-500">Blockchain Transaction</span>
                    <div className="flex items-center gap-1.5 font-mono text-slate-700 text-[11px]">
                      <span title={enrichedDetail.local.txHash}>
                        {truncateHex(enrichedDetail.local.txHash, 10, 8)}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(enrichedDetail.local!.txHash!, "tx")}
                        className="text-slate-400 hover:text-[#007EA7] transition-colors p-0.5"
                        title="Copy Transaction Hash"
                      >
                        {copiedField === "tx" ? (
                          <Check className="size-3 text-emerald-600" />
                        ) : (
                          <Copy className="size-3" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Blockchain Block Number (Only for Blockchain) */}
                {result.verificationMethod !== "DATABASE" && enrichedDetail?.local?.blockNumber && (
                  <div className="flex justify-between items-center py-2">
                    <span className="text-slate-500">Blockchain Block Number</span>
                    <span className="font-mono text-slate-800">
                      #{enrichedDetail.local.blockNumber}
                    </span>
                  </div>
                )}

                {/* Issuer Blockchain Address (Only for Blockchain) */}
                {result.verificationMethod !== "DATABASE" && (result.issuerAddress || enrichedDetail?.blockchain?.issuerAddress) && (
                  <div className="flex justify-between items-center py-2">
                    <span className="text-slate-500">Issuer Blockchain Address</span>
                    <div className="flex items-center gap-1.5 font-mono text-slate-700 text-[11px]">
                      <span title={result.issuerAddress || enrichedDetail?.blockchain?.issuerAddress}>
                        {truncateHex(
                          result.issuerAddress || enrichedDetail?.blockchain?.issuerAddress || "",
                          10,
                          8
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          copyToClipboard(
                            result.issuerAddress || enrichedDetail?.blockchain?.issuerAddress || "",
                            "issuerAddr"
                          )
                        }
                        className="text-slate-400 hover:text-[#007EA7] transition-colors p-0.5"
                        title="Copy Issuer Address"
                      >
                        {copiedField === "issuerAddr" ? (
                          <Check className="size-3 text-emerald-600" />
                        ) : (
                          <Copy className="size-3" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Centralized Storage Architecture (Only for Database) */}
                {result.verificationMethod === "DATABASE" && (
                  <div className="flex justify-between items-center py-2">
                    <span className="text-slate-500">Storage Architecture</span>
                    <span className="font-medium text-slate-700">
                      Centralized SQLite Certificate Registry
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* 3. Secondary Document Preview (Useful, but secondary to result) */}
            {file && (
              <div className="rounded-lg border border-[#E2E8F0] bg-slate-50/30 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Uploaded Document Preview
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    {file.name} ({formatFileSize(file.size)})
                  </span>
                </div>

                <div className="rounded-md border border-[#E2E8F0] bg-white overflow-hidden max-h-[160px] flex items-center justify-center p-2">
                  {isImage && previewUrl ? (
                    <img
                      src={previewUrl}
                      alt="Verified Certificate Preview"
                      className="max-h-[150px] w-full object-contain"
                    />
                  ) : isPdf && previewUrl ? (
                    <iframe
                      src={`${previewUrl}#toolbar=0&navpanes=0`}
                      title="PDF Certificate"
                      className="w-full h-[150px] border-none"
                    />
                  ) : (
                    <div className="flex items-center gap-2 text-slate-500 text-xs py-4">
                      <FileText className="size-5 text-[#007EA7]" />
                      <span>{file.name}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 4. Available Actions Bar (Result-dependent) */}
            <div className="pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row items-center justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={handleVerifyAnother}
                className="w-full sm:w-auto h-9 text-xs border-[#E2E8F0] text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="size-3.5 mr-1.5" />
                Verify Another
              </Button>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                {/* VALID or REVOKED: View Certificate Details if available */}
                {(result.status === "VALID" || result.status === "REVOKED") && enrichedDetail && (
                  <Button
                    type="button"
                    onClick={() => setIsDetailsModalOpen(true)}
                    className="w-full sm:w-auto h-9 text-xs bg-[#007EA7] text-white hover:bg-[#006687] font-semibold shadow-sm"
                  >
                    <Eye className="size-3.5 mr-1.5" />
                    View Certificate Details
                  </Button>
                )}

                {(user?.role === "VERIFIER" || user?.role === "ADMIN") && (
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className="h-9 text-xs text-slate-600 hover:text-[#007EA7]"
                  >
                    <Link to="/verifier/history">
                      View Verification History
                      <ExternalLink className="size-3 ml-1.5" />
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Inspection Modal ───────────────────────────────────── */}
      {result && result.exists && (
        <CertificateDetailsModal
          certificateId={result.certificateId}
          open={isDetailsModalOpen}
          onOpenChange={setIsDetailsModalOpen}
          userRole={user?.role}
          currentUserId={user?.id}
        />
      )}
    </div>
  );
}
