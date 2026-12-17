/**
 * RegisterCertificate.tsx
 *
 * Real Issuer Certificate Registration workflow for CertVerify.
 * Anchors certificate cryptographic SHA-256 fingerprint on the blockchain.
 *
 * Real workflow:
 *  1. User enters Certificate ID, optional Recipient Name, and selects file
 *  2. Static file preview (safe PDF / Image preview)
 *  3. Client-side input validation
 *  4. Authenticated multipart POST /api/certificates
 *  5. Backend generates SHA-256, writes to smart contract, confirms tx, and stores SQLite record
 *  6. Displays truthful processing state without fake delays
 *  7. Renders full registration receipt with real transaction hash and SHA-256
 */
import {
  useState,
  useRef,
  useCallback,
  useEffect,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import { Link } from "react-router-dom";
import {
  Upload,
  X,
  FileText,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  Hash,
  Link2,
  Database,
  ArrowLeft,
  Copy,
  Check,
  Eye,
  Loader2,
  FilePlus,
  ShieldCheck,
  User,
  Calendar,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { useApi } from "@/hooks/useApi";
import { useAuth } from "@/contexts/AuthContext";
import { cn, formatFileSize, formatDate, computeFileSHA256 } from "@/lib/utils";
import { Certificate3D } from "@/components/certificate/Certificate3D";
import { MethodSelector } from "@/components/common/MethodSelector";
import type { RegisterResult, VerificationMethod } from "@/types";
import type { Certificate3DPhase } from "@/types/certificate3d";

// ── Validation Constants (Matches Backend Exactly) ────────
const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
];
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const CERT_ID_MAX_LENGTH = 256;

type PageStatus = "idle" | "submitting" | "success";

export default function RegisterCertificate() {
  const { request } = useApi();
  const { user } = useAuth();

  // ── Form State ────────────────────────────────────────────
  const [verificationMethod, setVerificationMethod] = useState<VerificationMethod>("BLOCKCHAIN");
  const [certId, setCertId] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [clientComputedHash, setClientComputedHash] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<"3d" | "raw">("3d");
  const [regPhase, setRegPhase] = useState<Certificate3DPhase>("idle");
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Status & Error State ──────────────────────────────────
  const [pageStatus, setPageStatus] = useState<PageStatus>("idle");
  const [certIdError, setCertIdError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [result, setResult] = useState<RegisterResult | null>(null);

  // ── Copy Feedback State ───────────────────────────────────
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const copyToClipboard = (text: string, fieldName: string) => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

  // ── Clean up Object URLs ──────────────────────────────────
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // ── File Validation & Selection ───────────────────────────
  const validateFile = (f: File): string | null => {
    if (!ALLOWED_MIME_TYPES.includes(f.type)) {
      return "Unsupported file type. Allowed formats: PDF, PNG, JPEG, WebP.";
    }
    if (f.size > MAX_FILE_SIZE_BYTES) {
      return `File too large (${formatFileSize(f.size)}). Maximum allowed size is 10 MB.`;
    }
    if (f.size === 0) {
      return "File is empty. Please select a valid document.";
    }
    return null;
  };

  const handleSelectedFile = useCallback(
    (f: File) => {
      setFileError(null);
      setGeneralError(null);
      const errorMsg = validateFile(f);
      if (errorMsg) {
        setFileError(errorMsg);
        return;
      }

      // Revoke previous preview URL if any
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }

      setFile(f);
      const url = URL.createObjectURL(f);
      setPreviewUrl(url);
      setRegPhase("selected");
      setTimeout(() => setRegPhase("presenting"), 150);
    },
    [previewUrl]
  );

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      handleSelectedFile(selected);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile) {
      handleSelectedFile(droppedFile);
    }
  };

  const handleRemoveFile = useCallback(() => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setFile(null);
    setClientComputedHash(null);
    setPreviewUrl(null);
    setFileError(null);
    setRegPhase("idle");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [previewUrl]);

  // ── Input Validation ──────────────────────────────────────
  const validateInputs = (): boolean => {
    let isValid = true;
    const trimmedId = certId.trim();

    if (!trimmedId) {
      setCertIdError("Certificate ID is required.");
      isValid = false;
    } else if (trimmedId.length > CERT_ID_MAX_LENGTH) {
      setCertIdError(
        `Certificate ID must not exceed ${CERT_ID_MAX_LENGTH} characters.`
      );
      isValid = false;
    } else if (/[\x00-\x1f\x7f\\]/.test(trimmedId)) {
      setCertIdError(
        "Certificate ID must not contain control characters or backslashes."
      );
      isValid = false;
    } else {
      setCertIdError(null);
    }

    if (!file) {
      setFileError("Please select a certificate file (PDF or image).");
      isValid = false;
    } else {
      const fileValidationErr = validateFile(file);
      if (fileValidationErr) {
        setFileError(fileValidationErr);
        isValid = false;
      }
    }

    return isValid;
  };

  // ── Real Submission — Sequential operations without fake delays ──────
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (pageStatus === "submitting") return;
    setGeneralError(null);

    if (!validateInputs()) {
      return;
    }

    setPageStatus("submitting");

    // Stage 1: Read document binary data
    setRegPhase("reading");
    let hash: string;
    try {
      // Stage 2: Calculate real SHA-256 via browser Web Crypto API
      setRegPhase("hashing");
      hash = await computeFileSHA256(file!);
      setClientComputedHash(hash);
    } catch {
      setGeneralError("Failed to read and calculate the SHA-256 fingerprint of the selected document.");
      setRegPhase("error");
      setPageStatus("idle");
      return;
    }

    // Stage 3: Submit transaction to backend registry
    setRegPhase("blockchainPending");
    const formData = new FormData();
    formData.append("certificateId", certId.trim());
    formData.append("verificationMethod", verificationMethod);
    if (recipientName.trim()) {
      formData.append("recipientName", recipientName.trim());
    }
    formData.append("certificate", file!);

    try {
      const res = await request<RegisterResult>("/api/certificates", {
        method: "POST",
        body: formData,
      });

      if (res.success) {
        setResult(res.data);
        setRegPhase("registered");
        setPageStatus("success");
      } else {
        const message =
          res.error?.message ||
          "Certificate registration failed. Please check the inputs and try again.";
        setGeneralError(message);
        setRegPhase("error");
        setPageStatus("idle");
      }
    } catch {
      setGeneralError(
        "Unable to reach the server. Please verify your connection and ensure the backend is running."
      );
      setRegPhase("error");
      setPageStatus("idle");
    }
  };

  // Reset form to register another certificate
  const handleResetForm = () => {
    handleRemoveFile();
    setCertId("");
    setRecipientName("");
    setClientComputedHash(null);
    setCertIdError(null);
    setFileError(null);
    setGeneralError(null);
    setResult(null);
    setPageStatus("idle");
  };

  // ──────────────────────────────────────────────────────────
  // RENDER: SUCCESS RECEIPT STATE
  // ──────────────────────────────────────────────────────────
  if (pageStatus === "success" && result) {
    const isImage = result.file.mimeType.startsWith("image/");
    const isPdf = result.file.mimeType === "application/pdf";

    return (
      <div className="w-full flex flex-col gap-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#E2E8F0] pb-5">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" asChild className="shrink-0">
              <Link to="/issuer/certificates" aria-label="Back to certificates">
                <ArrowLeft className="size-4" />
              </Link>
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-[#040F25]">
                  Certificate Registered
                </h1>
                <StatusBadge variant="active" label="VALID" showDot />
              </div>
              <p className="mt-0.5 text-sm text-slate-500">
                Cryptographic record permanently anchored to the blockchain.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResetForm}
              className="h-9 border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50"
            >
              <FilePlus className="size-3.5 mr-1.5" />
              Issue Another
            </Button>

            <Button
              asChild
              size="sm"
              className="h-9 bg-[#007EA7] text-white hover:bg-[#006687]"
            >
              <Link to="/issuer/certificates">
                View in My Certificates
                <ChevronRight className="size-4 ml-1" />
              </Link>
            </Button>
          </div>
        </div>

        {/* Success Banner */}
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-5">
          <div className="flex items-start gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white mt-0.5">
              <CheckCircle2 className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-bold text-emerald-950">
                {result.verificationMethod === "DATABASE"
                  ? "Registration Confirmed in Centralized Database"
                  : "Registration Confirmed on Ledger"}
              </h2>
              <p className="mt-1 text-xs text-emerald-800 leading-relaxed">
                {result.verificationMethod === "DATABASE" ? (
                  <>
                    Certificate <strong>{result.certificateId}</strong> has been successfully
                    hashed using SHA-256 and stored in the conventional centralized SQLite database registry.
                  </>
                ) : (
                  <>
                    Certificate <strong>{result.certificateId}</strong> has been successfully
                    hashed using SHA-256 and confirmed on the blockchain in block{" "}
                    <span className="font-mono font-semibold">#{result.blockNumber}</span>.
                  </>
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Receipt Cards Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Column 1 & 2: Authoritative Receipt */}
          <div className="lg:col-span-2 space-y-6">
            {/* Registration Receipt Card */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E2E8F0] bg-slate-50/60 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="size-4 text-[#007EA7]" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-[#040F25]">
                    Cryptographic Registration Receipt
                  </h3>
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#007EA7]">
                  {result.verificationMethod === "DATABASE"
                    ? "Centralized Registry Record"
                    : "Authoritative Ledger Record"}
                </span>
              </div>

              <div className="divide-y divide-[#E2E8F0] text-xs">
                {/* Verification Method */}
                <div className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-slate-500 font-medium">
                    <Database className="size-3.5 text-slate-400" />
                    <span>Verification Method</span>
                  </div>
                  <span className="font-semibold text-[#040F25]">
                    {result.verificationMethod === "DATABASE"
                      ? "Conventional Database"
                      : "Blockchain"}
                  </span>
                </div>

                {/* Trusted Record & Source */}
                <div className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-slate-500 font-medium">
                    <ShieldCheck className="size-3.5 text-slate-400" />
                    <span>Trusted Record</span>
                  </div>
                  <div className="text-right">
                    <span className="font-semibold text-[#040F25] block">
                      {result.verificationMethod === "DATABASE"
                        ? "SQLite Database"
                        : "Smart Contract"}
                    </span>
                    <span className="text-[11px] text-slate-400 block">
                      {result.verificationMethod === "DATABASE"
                        ? "Source: Centralized Database"
                        : "Source: Blockchain Ledger"}
                    </span>
                  </div>
                </div>

                {/* Certificate ID */}
                <div className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-slate-500 font-medium">
                    <FileText className="size-3.5 text-slate-400" />
                    <span>Certificate ID</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-sm text-[#040F25] break-all">
                      {result.certificateId}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(result.certificateId, "certId")}
                      className="text-slate-400 hover:text-[#007EA7] transition-colors p-1"
                      title="Copy Certificate ID"
                    >
                      {copiedField === "certId" ? (
                        <Check className="size-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Recipient */}
                <div className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-slate-500 font-medium">
                    <User className="size-3.5 text-slate-400" />
                    <span>Recipient Name</span>
                  </div>
                  <span className="font-medium text-[#040F25]">
                    {result.recipientName || "—"}
                  </span>
                </div>

                {/* Issuer */}
                <div className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-slate-500 font-medium">
                    <User className="size-3.5 text-slate-400" />
                    <span>Issuer Account</span>
                  </div>
                  <div className="text-right">
                    <span className="font-medium text-[#040F25]">
                      {user?.username || `Issuer #${result.issuerUserId}`}
                    </span>
                    {result.issuerAddress && (
                      <p className="text-[11px] font-mono text-slate-400 truncate max-w-xs">
                        {result.issuerAddress}
                      </p>
                    )}
                  </div>
                </div>

                {/* Registered Timestamp */}
                <div className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-slate-500 font-medium">
                    <Calendar className="size-3.5 text-slate-400" />
                    <span>Registration Timestamp</span>
                  </div>
                  <span className="font-medium text-[#040F25]">
                    {formatDate(result.registeredAt)}
                  </span>
                </div>

                {/* Blockchain Block Number (Only if Blockchain) */}
                {result.verificationMethod !== "DATABASE" && result.blockNumber !== undefined && (
                  <div className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-slate-500 font-medium">
                      <Database className="size-3.5 text-slate-400" />
                      <span>Block Number</span>
                    </div>
                    <span className="font-mono font-bold text-slate-800">
                      #{result.blockNumber}
                    </span>
                  </div>
                )}

                {/* Blockchain Transaction Hash (Only if Blockchain) */}
                {result.verificationMethod !== "DATABASE" && result.txHash && (
                  <div className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-slate-500 font-medium">
                      <Link2 className="size-3.5 text-[#007EA7]" />
                      <span>Transaction Hash</span>
                    </div>
                    <div className="flex items-center gap-2 max-w-full sm:max-w-md">
                      <span className="font-mono text-[11px] text-slate-800 truncate select-all">
                        {result.txHash}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(result.txHash!, "txHash")}
                        className="text-slate-400 hover:text-[#007EA7] transition-colors p-1 shrink-0"
                        title="Copy Transaction Hash"
                      >
                        {copiedField === "txHash" ? (
                          <Check className="size-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Cryptographic Hash Section */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <Hash className="size-4 text-[#007EA7]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    SHA-256 Cryptographic Fingerprint
                  </h3>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => copyToClipboard(result.sha256Hex, "sha256")}
                  className="h-7 px-2.5 text-xs text-slate-600 hover:text-[#007EA7]"
                >
                  {copiedField === "sha256" ? (
                    <>
                      <Check className="size-3 text-emerald-600 mr-1" />
                      <span className="text-emerald-600 font-semibold">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="size-3 mr-1" />
                      Copy SHA-256
                    </>
                  )}
                </Button>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 break-all select-all">
                {result.sha256Hex}
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                Generated from the uploaded file bytes and immutably written to the Solidity smart contract.
              </p>
            </div>
          </div>

          {/* Column 3: 3D Credential, Document & Next Actions */}
          <div className="space-y-6">
            {/* 3D Certificate Credential Card */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm space-y-3 flex flex-col items-center">
              <div className="flex items-center justify-between w-full border-b border-[#E2E8F0] pb-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Digital Credential (3D)
                </h3>
                <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200">
                  Registered On-Chain
                </span>
              </div>
              <div className="w-full">
                <Certificate3D
                  size="responsive"
                  phase="registered"
                  interactive={true}
                  showHash={true}
                  data={{
                    certificateId: result.certificateId,
                    recipientName: result.recipientName,
                    issuerName: user?.username || `Issuer #${result.issuerUserId}`,
                    sha256Hash: result.sha256Hex,
                    txHash: result.txHash,
                    blockNumber: result.blockNumber,
                    issueDate: formatDate(result.registeredAt),
                  }}
                />
              </div>
            </div>

            {/* File Record Card */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Stored Document
              </h3>

              <div className="flex items-start gap-3 p-3 rounded-lg border border-[#E2E8F0] bg-slate-50">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white border border-[#E2E8F0] text-[#007EA7]">
                  <FileText className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#040F25] truncate">
                    {result.file.originalFilename}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {result.file.mimeType} · {formatFileSize(result.file.fileSizeBytes)}
                  </p>
                </div>
              </div>

              {/* Static Preview thumbnail if available */}
              {previewUrl && (
                <div className="rounded-lg border border-[#E2E8F0] overflow-hidden bg-slate-100 max-h-56 flex items-center justify-center">
                  {isImage ? (
                    <img
                      src={previewUrl}
                      alt="Registered Certificate Preview"
                      className="max-h-56 w-full object-contain"
                    />
                  ) : isPdf ? (
                    <iframe
                      src={previewUrl}
                      title="Registered Certificate PDF"
                      className="w-full h-56 pointer-events-none"
                    />
                  ) : null}
                </div>
              )}

              <p className="text-[11px] leading-relaxed text-slate-500">
                The original file is securely stored off-chain on the server repository.
                Verification evaluates document authenticity against the immutable on-chain hash.
              </p>
            </div>

            {/* Quick Actions Card */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Next Steps
              </h3>

              <Button
                asChild
                className="w-full h-9 bg-[#007EA7] text-white hover:bg-[#006687] justify-center"
              >
                <Link to="/issuer/certificates">
                  <FileText className="size-3.5 mr-2" />
                  View in My Certificates
                </Link>
              </Button>

              <Button
                asChild
                variant="outline"
                className="w-full h-9 border-[#E2E8F0] text-slate-700 hover:bg-slate-50 justify-center"
              >
                <Link to="/verify">
                  <ShieldCheck className="size-3.5 mr-2" />
                  Test Verification
                </Link>
              </Button>

              <Button
                type="button"
                variant="ghost"
                onClick={handleResetForm}
                className="w-full h-9 text-slate-600 hover:text-[#007EA7] justify-center text-xs"
              >
                Issue Another Certificate
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ──────────────────────────────────────────────────────────
  // RENDER: MAIN ISSUE FORM
  // ──────────────────────────────────────────────────────────
  const isSelectedImage = file?.type.startsWith("image/");
  const isSelectedPdf = file?.type === "application/pdf";

  return (
    <div className="w-full flex flex-col gap-6">
      {/* ── Page Header ──────────────────────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#E2E8F0] pb-5">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild className="shrink-0">
            <Link to="/issuer/certificates" aria-label="Back to certificates">
              <ArrowLeft className="size-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#040F25]">
              Issue Certificate
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Upload a document to compute its cryptographic hash and anchor its verification record on the blockchain.
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          asChild
          className="h-9 border-[#E2E8F0] text-slate-700 hover:bg-slate-50 shrink-0"
        >
          <Link to="/issuer/certificates">
            <FileText className="size-3.5 mr-1.5" />
            My Certificates
          </Link>
        </Button>
      </div>

      {/* General Error Alert */}
      {generalError && (
        <div
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800"
          role="alert"
        >
          <AlertTriangle className="size-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-red-950">Registration Error</p>
            <p className="mt-0.5 leading-relaxed">{generalError}</p>
          </div>
          <button
            type="button"
            onClick={() => setGeneralError(null)}
            className="text-red-400 hover:text-red-600 font-bold ml-2"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Form & Preview Grid */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Form Details */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-sm space-y-5">
            <div className="border-b border-[#E2E8F0] pb-3">
              <h2 className="text-base font-bold text-[#040F25]">
                Certificate Details
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Provide unique identification and upload the official certificate file.
              </p>
            </div>

            {/* Registration Method Selector */}
            <MethodSelector
              value={verificationMethod}
              onChange={setVerificationMethod}
              label="Registration Method"
              disabled={pageStatus === "submitting"}
            />

            {/* Certificate ID */}
            <div>
              <label
                htmlFor="cert-id"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
              >
                Certificate Identifier <span className="text-red-500">*</span>
              </label>
              <input
                id="cert-id"
                type="text"
                value={certId}
                onChange={(e) => {
                  setCertId(e.target.value);
                  setCertIdError(null);
                  setGeneralError(null);
                }}
                disabled={pageStatus === "submitting"}
                placeholder="e.g. CERT-2026-CS101"
                className={cn(
                  "h-10 w-full rounded-lg border bg-slate-50 px-3 text-sm text-[#040F25] font-mono",
                  "placeholder:text-slate-400 placeholder:font-sans focus:bg-white focus:outline-none focus:ring-1",
                  "disabled:opacity-50 disabled:cursor-not-allowed transition-colors",
                  certIdError
                    ? "border-red-400 focus:border-red-500 focus:ring-red-200"
                    : "border-[#E2E8F0] focus:border-[#007EA7] focus:ring-[#007EA7]/30"
                )}
                aria-required="true"
                aria-invalid={certIdError ? "true" : "false"}
              />
              {certIdError ? (
                <p className="mt-1 text-xs text-red-600 font-medium" role="alert">
                  {certIdError}
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-slate-400">
                  Unique on-chain key. Alphanumeric, hyphens, and underscores permitted.
                </p>
              )}
            </div>

            {/* Recipient Name */}
            <div>
              <label
                htmlFor="recipient-name"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
              >
                Recipient Name <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <input
                id="recipient-name"
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                disabled={pageStatus === "submitting"}
                placeholder="e.g. Alexander Wright"
                maxLength={120}
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 text-sm text-[#040F25] placeholder:text-slate-400 focus:bg-white focus:border-[#007EA7] focus:outline-none focus:ring-1 focus:ring-[#007EA7]/30 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Name of the student or certificate holder for registry searchability.
              </p>
            </div>

            {/* File Upload Area */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5">
                Certificate Document <span className="text-red-500">*</span>
              </label>

              {!file ? (
                <div
                  onDrop={handleDrop}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (pageStatus !== "submitting") setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onClick={() => {
                    if (pageStatus !== "submitting") fileInputRef.current?.click();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      fileInputRef.current?.click();
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  className={cn(
                    "flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-8 text-center transition-all cursor-pointer",
                    isDragging
                      ? "border-[#007EA7] bg-[#007EA7]/5"
                      : "border-[#CBD5E1] bg-slate-50/50 hover:border-[#007EA7]/60 hover:bg-slate-50",
                    pageStatus === "submitting" && "opacity-50 cursor-not-allowed pointer-events-none"
                  )}
                  aria-label="Drop certificate file here or click to browse"
                >
                  <div className="flex size-12 items-center justify-center rounded-xl bg-white border border-[#E2E8F0] text-[#007EA7] shadow-sm">
                    <Upload className="size-6" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#040F25]">
                      Drop your certificate file here
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      or <span className="text-[#007EA7] font-semibold underline underline-offset-2">browse files</span> from your computer
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400 font-medium">
                    <span>PDF, PNG, JPEG, WebP</span>
                    <span>•</span>
                    <span>Max 10 MB</span>
                  </div>
                </div>
              ) : (
                /* Selected File Chip */
                <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/80 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white border border-[#E2E8F0] text-[#007EA7]">
                        <FileText className="size-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#040F25] truncate">
                          {file.name}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {file.type || "application/octet-stream"} · {formatFileSize(file.size)}
                        </p>
                      </div>
                    </div>

                    {pageStatus !== "submitting" && (
                      <button
                        type="button"
                        onClick={handleRemoveFile}
                        className="rounded-md p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        title="Remove file"
                        aria-label="Remove selected file"
                      >
                        <X className="size-4" />
                      </button>
                    )}
                  </div>

                  {pageStatus !== "submitting" && (
                    <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-2.5 text-xs">
                      <span className="text-emerald-700 font-medium flex items-center gap-1">
                        <CheckCircle2 className="size-3.5 text-emerald-600" />
                        Ready to hash & upload
                      </span>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-[#007EA7] hover:underline font-semibold text-xs"
                      >
                        Change file
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Hidden Native File Input */}
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={handleFileInputChange}
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
              />

              {fileError && (
                <p className="mt-1.5 text-xs text-red-600 font-medium" role="alert">
                  {fileError}
                </p>
              )}
            </div>

            {/* Processing State Notice */}
            {pageStatus === "submitting" && (
              <div className="rounded-xl border border-[#007EA7]/20 bg-[#007EA7]/5 p-4 space-y-2">
                <div className="flex items-center gap-2.5 text-[#007EA7] font-semibold text-xs">
                  <Loader2 className="size-4 animate-spin" />
                  <span>
                    {verificationMethod === "DATABASE"
                      ? "Storing certificate record in centralized database…"
                      : "Securing certificate record on blockchain…"}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed pl-6.5">
                  {verificationMethod === "DATABASE"
                    ? "Computing SHA-256 cryptographic digest, validating document integrity, and writing record to the SQLite centralized registry."
                    : "Computing SHA-256 cryptographic digest, submitting transaction to the Ethereum smart contract, and awaiting block confirmation."}
                </p>
              </div>
            )}

            {/* Form Actions */}
            <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
              <Button
                type="submit"
                disabled={pageStatus === "submitting" || !certId.trim() || !file}
                className="w-full sm:flex-1 h-10 bg-[#007EA7] text-white hover:bg-[#006687] text-xs font-semibold shadow-sm"
              >
                {pageStatus === "submitting" ? (
                  <>
                    <Loader2 className="size-4 animate-spin mr-2" />
                    Registering…
                  </>
                ) : (
                  <>
                    <ShieldCheck className="size-4 mr-2" />
                    Issue Certificate
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                asChild
                disabled={pageStatus === "submitting"}
                className="w-full sm:w-auto h-10 border-[#E2E8F0] text-slate-700 hover:bg-slate-50 text-xs"
              >
                <Link to="/issuer/certificates">Cancel</Link>
              </Button>
            </div>
          </div>
        </div>

        {/* Right Column: 3D Certificate & Document Preview */}
        <div className="lg:col-span-5 space-y-6">
          {/* Preview Card */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div className="flex items-center gap-2">
                <Eye className="size-4 text-[#007EA7]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  {previewMode === "3d" ? "Digital Credential" : "Document File"}
                </h3>
              </div>
              {file && (
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setPreviewMode("3d")}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-[11px] transition-colors",
                      previewMode === "3d"
                        ? "bg-white text-[#007EA7] shadow-sm font-semibold"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    3D Credential
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode("raw")}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-[11px] transition-colors",
                      previewMode === "raw"
                        ? "bg-white text-[#007EA7] shadow-sm font-semibold"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    Raw File
                  </button>
                </div>
              )}
            </div>

            {previewUrl && file ? (
              previewMode === "3d" ? (
                <div className="flex flex-col items-center justify-center p-2 min-h-[300px]">
                  <Certificate3D
                    size="responsive"
                    phase={regPhase}
                    interactive={pageStatus !== "submitting"}
                    showHash={true}
                    stageLabel={
                      regPhase === "reading"
                        ? "Reading certificate document…"
                        : regPhase === "hashing"
                        ? "Generating SHA-256 fingerprint…"
                        : regPhase === "blockchainPending"
                        ? "Anchoring on blockchain ledger…"
                        : undefined
                    }
                    data={{
                      certificateId: certId.trim() || "CERT-PENDING",
                      recipientName: recipientName.trim() || (certId.trim() ? "Credential Recipient" : undefined),
                      issuerName: user?.username || "Authorized Issuer",
                      programName: "Verified Academic Credential",
                      institutionName: "CertVerify Ledger Authority",
                      issueDate: "Pending Registration",
                      sha256Hash: clientComputedHash,
                    }}
                  />
                </div>
              ) : (
                <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 overflow-hidden flex items-center justify-center min-h-[300px] max-h-[420px]">
                  {isSelectedImage ? (
                    <img
                      src={previewUrl}
                      alt="Certificate document preview"
                      className="max-h-[400px] w-full object-contain p-2"
                    />
                  ) : isSelectedPdf ? (
                    <iframe
                      src={previewUrl}
                      title="Certificate PDF preview"
                      className="w-full h-[400px] rounded border-0"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center p-8 text-center text-slate-400">
                      <FileText className="size-10 text-slate-300 mb-2" />
                      <p className="text-xs font-medium text-slate-600">{file.name}</p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Preview unavailable for this format.
                      </p>
                    </div>
                  )}
                </div>
              )
            ) : (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#E2E8F0] bg-slate-50/50 p-12 text-center text-slate-400 min-h-[300px]">
                <FileText className="size-10 text-slate-300 mb-2" aria-hidden="true" />
                <p className="text-xs font-medium text-slate-600">
                  No document selected
                </p>
                <p className="text-[11px] text-slate-400 max-w-xs mt-1">
                  Upload a PDF or image certificate to inspect its 3D credential before issuing it on-chain.
                </p>
              </div>
            )}
          </div>

          {/* How It Works Card */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Registration Lifecycle
            </h3>
            <div className="space-y-3 text-xs">
              <div className="flex items-start gap-2.5">
                <div className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#007EA7]/10 text-[#007EA7] font-bold text-[10px] mt-0.5">
                  1
                </div>
                <div>
                  <p className="font-semibold text-[#040F25]">SHA-256 Digest</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    The backend computes an irreversible 256-bit hash directly from the raw file bytes.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#007EA7]/10 text-[#007EA7] font-bold text-[10px] mt-0.5">
                  2
                </div>
                <div>
                  <p className="font-semibold text-[#040F25]">Smart Contract Ledger</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    The certificate hash, ID, and issuer address are recorded on the Ethereum blockchain via Solidity smart contract.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#007EA7]/10 text-[#007EA7] font-bold text-[10px] mt-0.5">
                  3
                </div>
                <div>
                  <p className="font-semibold text-[#040F25]">Off-Chain Document Security</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    The certificate file is safely archived in private off-chain storage for future verification checks.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
