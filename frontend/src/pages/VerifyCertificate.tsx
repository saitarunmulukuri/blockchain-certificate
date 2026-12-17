import { useState, useRef, useCallback, type ChangeEvent, type DragEvent } from "react";
import {
  Upload, X, FileText, CheckCircle, AlertTriangle,
  XCircle, HelpCircle, Hash, Link2, ArrowLeft, RefreshCw,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { cn, formatFileSize, truncateHex, formatDate } from "@/lib/utils";
import { useApi } from "@/hooks/useApi";
import type { VerifyResult } from "@/types";
import type { AnimationPhase } from "@/components/CertificateAnimation";
import { CertificateAnimation } from "@/components/CertificateAnimation";

const ALLOWED_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;

type PageState = "idle" | "submitting" | "result" | "error";

// ── Result UI config ──────────────────────────────────────
const RESULT_CONFIG = {
  VALID: {
    icon: CheckCircle,
    label: "VALID",
    headline: "Certificate Verified",
    description: "This certificate is authentic. The document hash matches the blockchain record and has not been revoked.",
    containerClass: "border-emerald-200 bg-emerald-50",
    iconClass: "text-emerald-500",
    badgeClass: "bg-emerald-100 text-emerald-800",
    animPhase: "success" as AnimationPhase,
  },
  TAMPERED: {
    icon: AlertTriangle,
    label: "TAMPERED",
    headline: "Document Tampered",
    description: "The uploaded document's SHA-256 hash does NOT match the registered blockchain record. This document may have been altered after registration.",
    containerClass: "border-red-200 bg-red-50",
    iconClass: "text-red-500",
    badgeClass: "bg-red-100 text-red-800",
    animPhase: "error" as AnimationPhase,
  },
  REVOKED: {
    icon: XCircle,
    label: "REVOKED",
    headline: "Certificate Revoked",
    description: "This certificate has been officially revoked by the issuing authority. It is no longer considered valid even though the document is unmodified.",
    containerClass: "border-amber-200 bg-amber-50",
    iconClass: "text-amber-500",
    badgeClass: "bg-amber-100 text-amber-800",
    animPhase: "settled" as AnimationPhase,
  },
  NOT_FOUND: {
    icon: HelpCircle,
    label: "NOT FOUND",
    headline: "Certificate Not Found",
    description: "No certificate with this ID has been registered on the blockchain. The ID may be incorrect, or this certificate was never issued through this system.",
    containerClass: "border-slate-200 bg-slate-50",
    iconClass: "text-slate-400",
    badgeClass: "bg-slate-100 text-slate-700",
    animPhase: "settled" as AnimationPhase,
  },
};

export default function VerifyCertificate() {
  const { request } = useApi();
  const [certId, setCertId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [certIdError, setCertIdError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [pageState, setPageState] = useState<PageState>("idle");
  const [animPhase, setAnimPhase] = useState<AnimationPhase>("idle");
  const [stageLabel, setStageLabel] = useState("");
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function validateFile(f: File): string | null {
    if (!ALLOWED_TYPES.includes(f.type)) return "Unsupported file type. Allowed: PDF, PNG, JPEG, WebP.";
    if (f.size > MAX_BYTES) return `File too large. Maximum 10 MB.`;
    return null;
  }

  function handleFileChange(f: File) {
    setFileError(null);
    const err = validateFile(f);
    if (err) { setFileError(err); setFile(null); setAnimPhase("idle"); return; }
    setFile(f);
    setAnimPhase("appearing");
    setTimeout(() => setAnimPhase("settled"), 700);
  }

  const onFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) handleFileChange(f);
  };
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault(); setIsDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) handleFileChange(f);
  };
  const removeFile = useCallback(() => {
    setFile(null); setAnimPhase("idle"); setFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  const reset = () => {
    setFile(null); setAnimPhase("idle"); setCertId(""); setFileError(null);
    setCertIdError(null); setResult(null); setSubmitError(null);
    setPageState("idle"); setStageLabel("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  async function handleSubmit() {
    let valid = true;
    if (!certId.trim()) { setCertIdError("Certificate ID is required."); valid = false; } else setCertIdError(null);
    if (!file) { setFileError("Please select a certificate file."); valid = false; }
    if (!valid) return;

    setPageState("submitting");
    setSubmitError(null);
    setAnimPhase("processing");

    setStageLabel("Reading document…");
    await delay(350);
    setStageLabel("Generating SHA-256 hash…");
    await delay(500);
    setStageLabel("Querying blockchain…");

    const formData = new FormData();
    formData.append("certificateId", certId.trim());
    formData.append("certificate", file!);

    const res = await request<VerifyResult>("/api/certificates/verify", {
      method: "POST",
      body: formData,
    });

    if (res.success) {
      setResult(res.data);
      setAnimPhase(RESULT_CONFIG[res.data.status].animPhase);
      setPageState("result");
    } else {
      setSubmitError(res.error.message);
      setAnimPhase("error");
      setPageState("error");
    }
  }

  // ── Result view ───────────────────────────────────────────
  const renderResult = () => {
    if (!result) return null;
    const cfg = RESULT_CONFIG[result.status];
    const Icon = cfg.icon;

    return (
      <div className="flex flex-col gap-5">
        {/* Status banner */}
        <div className={cn("rounded-xl border p-5", cfg.containerClass)}>
          <div className="flex items-start gap-4">
            <div className={cn("flex size-11 shrink-0 items-center justify-center rounded-full",
              result.status === "VALID" ? "bg-emerald-100" :
              result.status === "TAMPERED" ? "bg-red-100" :
              result.status === "REVOKED" ? "bg-amber-100" : "bg-slate-100"
            )}>
              <Icon className={cn("size-6", cfg.iconClass)} aria-hidden="true" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-foreground">{cfg.headline}</h2>
                <span className={cn("rounded-md px-2 py-0.5 text-[11px] font-bold tracking-wide", cfg.badgeClass)}>
                  {cfg.label}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{cfg.description}</p>
            </div>
          </div>
        </div>

        {/* Detail table */}
        <div className="rounded-xl border border-border bg-white">
          <div className="border-b border-border px-6 py-3">
            <h3 className="text-[13px] font-semibold text-foreground">Verification Details</h3>
          </div>
          <div className="divide-y divide-border">
            <DetailRow icon={FileText} label="Certificate ID" value={result.certificateId} />
            <DetailRow icon={Hash} label="Submitted SHA-256" value={result.submittedHash} mono />
            <DetailRow icon={CheckCircle} label="Hash Matches" value={result.hashMatches ? "Yes — document is unmodified" : "No — document has been altered"} />
            <DetailRow icon={XCircle} label="Revoked" value={result.revoked ? "Yes — revoked on blockchain" : "No"} />
            {result.issuerAddress && <DetailRow icon={Link2} label="Issuer Address" value={truncateHex(result.issuerAddress, 10, 8)} mono />}
            {result.registeredAt && <DetailRow icon={CheckCircle} label="Registered At" value={formatDate(result.registeredAt)} />}
          </div>
        </div>

        {/* Tampered extra info */}
        {result.status === "TAMPERED" && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-600" aria-hidden="true" />
              <div>
                <p className="text-[13px] font-semibold text-red-900">Security Warning</p>
                <p className="mt-0.5 text-[12px] text-red-800">
                  The SHA-256 hash of the uploaded document does not match the hash recorded on the blockchain at registration time. This indicates the document has been modified since it was issued. Do not accept this certificate as valid.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Revoked stamp */}
        {result.status === "REVOKED" && (
          <div className="flex justify-center py-2">
            <div className="animate-revoke-stamp inline-flex items-center gap-2 rounded-lg border-2 border-red-500 px-5 py-2 text-red-600">
              <XCircle className="size-5" aria-hidden="true" />
              <span className="text-sm font-bold tracking-widest uppercase">Revoked</span>
            </div>
          </div>
        )}

        <div className="flex gap-3">
          <Button variant="outline" onClick={reset}>
            <RefreshCw className="size-3.5" />
            Verify Another
          </Button>
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/dashboard" aria-label="Back to dashboard"><ArrowLeft className="size-4" /></Link>
        </Button>
        <div>
          <h1 className="text-[30px] font-bold text-foreground">
            {pageState === "result" ? "Verification Result" : "Verify Certificate"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Verify a certificate's authenticity against the blockchain ledger
          </p>
        </div>
      </div>

      {pageState === "result" ? renderResult() : (
        <>
          <div className="rounded-xl border border-border bg-white">
            <div className="border-b border-border px-6 py-4">
              <h2 className="text-base font-semibold text-foreground">Upload for Verification</h2>
            </div>
            <div className="p-6 flex flex-col gap-5">
              {/* Cert ID */}
              <div>
                <label htmlFor="verify-cert-id" className="mb-1.5 block text-sm font-medium text-foreground">
                  Certificate ID <span className="text-destructive">*</span>
                </label>
                <input
                  id="verify-cert-id"
                  type="text"
                  placeholder="e.g. CERT-2026-001"
                  value={certId}
                  onChange={e => { setCertId(e.target.value); setCertIdError(null); }}
                  disabled={pageState === "submitting"}
                  className={cn(
                    "flex h-9 w-full rounded-md border bg-transparent px-3 py-1 text-sm shadow-sm transition-colors",
                    "placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                    "disabled:cursor-not-allowed disabled:opacity-50",
                    certIdError ? "border-destructive focus-visible:ring-destructive" : "border-input"
                  )}
                />
                {certIdError && <p className="mt-1 text-[12px] text-destructive" role="alert">{certIdError}</p>}
              </div>

              {/* File drop */}
              {!file ? (
                <div
                  onDrop={onDrop}
                  onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                  onDragLeave={() => setIsDragging(false)}
                  className={cn(
                    "flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-8 text-center cursor-pointer transition-colors",
                    isDragging ? "border-[#007EA7] bg-[#007EA7]/5" : "border-border hover:border-[#007EA7]/50 hover:bg-muted/30",
                    pageState === "submitting" && "pointer-events-none opacity-50"
                  )}
                  role="button" tabIndex={0}
                  aria-label="Drop zone for certificate file"
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={e => e.key === "Enter" && fileInputRef.current?.click()}
                >
                  <Upload className="size-8 text-muted-foreground/50" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-medium text-foreground">Drop your certificate here</p>
                    <p className="mt-0.5 text-[12px] text-muted-foreground">or <span className="text-[#007EA7]">browse</span></p>
                  </div>
                  <p className="text-[11px] text-muted-foreground">PDF, PNG, JPEG, WebP · max 10 MB</p>
                </div>
              ) : (
                <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 p-3">
                  <FileText className="size-5 shrink-0 text-[#007EA7]" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{file.name}</p>
                    <p className="text-[12px] text-muted-foreground">{formatFileSize(file.size)}</p>
                  </div>
                  {pageState !== "submitting" && (
                    <button onClick={removeFile} className="rounded p-1 text-muted-foreground hover:text-foreground" aria-label="Remove file">
                      <X className="size-4" />
                    </button>
                  )}
                </div>
              )}

              <input ref={fileInputRef} type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" className="sr-only" onChange={onFileInput} tabIndex={-1} aria-hidden="true" />
              {fileError && <p className="text-[12px] text-destructive" role="alert">{fileError}</p>}

              {/* Animation */}
              {animPhase !== "idle" && (
                <CertificateAnimation
                  phase={animPhase}
                  fileName={file?.name}
                  fileSize={file?.size}
                  stageLabel={stageLabel || undefined}
                />
              )}

              {/* Submit error */}
              {pageState === "error" && submitError && (
                <div className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2.5">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
                  <p className="text-sm text-destructive">{submitError}</p>
                </div>
              )}

              <Button
                onClick={handleSubmit}
                disabled={pageState === "submitting" || !file || !certId.trim()}
                loading={pageState === "submitting"}
                size="lg"
                className="w-full"
              >
                {pageState === "submitting" ? stageLabel || "Verifying…" : "Verify Certificate"}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function DetailRow({ icon: Icon, label, value, mono = false }: {
  icon: React.ElementType; label: string; value: string; mono?: boolean;
}) {
  return (
    <div className="flex items-start gap-3 px-6 py-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-[12px] text-muted-foreground">{label}</p>
        <p className={cn("mt-0.5 break-all text-sm font-medium text-foreground", mono && "font-mono text-[12px]")}>{value}</p>
      </div>
    </div>
  );
}

function delay(ms: number) { return new Promise(r => setTimeout(r, ms)); }
