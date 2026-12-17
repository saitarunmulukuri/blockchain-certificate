/**
 * CertificateAnimation — Premium 3D certificate interaction.
 *
 * Uses CSS perspective transforms only — no heavy 3D engine.
 * Reduced-motion fallback: shows a flat static representation.
 *
 * Phases:
 *  "idle"      → waiting for file
 *  "appearing" → certificate slides in with 3D tilt
 *  "settled"   → slight float, waiting for processing
 *  "processing"→ rhythmic slow rotation to indicate activity
 *  "success"   → settles flat, green confirmation
 *  "error"     → shake, red tint
 *
 * The animation is purely visual — the actual file upload is handled
 * separately and triggers phase transitions via the `phase` prop.
 */
import { FileText, CheckCircle, AlertTriangle, Shield } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatFileSize } from "@/lib/utils";

export type AnimationPhase =
  | "idle"
  | "appearing"
  | "settled"
  | "processing"
  | "success"
  | "error";

interface CertificateAnimationProps {
  phase: AnimationPhase;
  fileName?: string;
  fileSize?: number;
  /** Processing stage label shown while phase === "processing" */
  stageLabel?: string;
  className?: string;
}

export function CertificateAnimation({
  phase,
  fileName,
  fileSize,
  stageLabel,
  className,
}: CertificateAnimationProps) {
  // Respect reduced-motion preference
  const prefersReducedMotion =
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;

  const containerClass = cn(
    "relative flex items-center justify-center",
    className
  );

  if (phase === "idle") {
    return (
      <div className={cn(containerClass, "min-h-[180px]")}>
        <div className="flex flex-col items-center gap-3 text-muted-foreground/40">
          <FileText className="size-14" aria-hidden="true" />
          <p className="text-sm">Select a certificate file</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(containerClass, "min-h-[220px]")}
      aria-live="polite"
      aria-atomic="true"
    >
      <div
        className={cn(
          "relative flex flex-col items-center gap-4",
          !prefersReducedMotion && [
            phase === "appearing" && "animate-cert-appear",
            phase === "settled" && "animate-cert-float",
            phase === "processing" && "animate-cert-process",
            phase === "success" && "animate-cert-success",
            phase === "error" && "animate-cert-error",
          ]
        )}
        style={
          prefersReducedMotion
            ? {}
            : {
                perspective: "800px",
                transformStyle: "preserve-3d",
              }
        }
      >
        {/* Certificate card */}
        <div
          className={cn(
            "relative w-48 rounded-lg border-2 bg-white shadow-lg",
            "transition-all duration-500",
            phase === "success"
              ? "border-emerald-400 shadow-emerald-100"
              : phase === "error"
              ? "border-red-400 shadow-red-100"
              : phase === "processing"
              ? "border-[#007EA7]/50 shadow-[#007EA7]/10"
              : "border-border"
          )}
          style={
            !prefersReducedMotion
              ? {
                  transform:
                    phase === "settled"
                      ? "rotateX(4deg) rotateY(-3deg)"
                      : phase === "processing"
                      ? "rotateX(2deg) rotateY(0deg)"
                      : "none",
                  transition: "transform 600ms cubic-bezier(0.34, 1.56, 0.64, 1)",
                }
              : {}
          }
        >
          {/* Header stripe */}
          <div
            className={cn(
              "rounded-t-md px-3 py-2",
              phase === "success"
                ? "bg-emerald-500"
                : phase === "error"
                ? "bg-red-500"
                : "bg-[#040F25]"
            )}
          >
            <div className="flex items-center gap-2">
              <Shield className="size-3 text-white/80" aria-hidden="true" />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-white/80">
                {phase === "success"
                  ? "Registered"
                  : phase === "error"
                  ? "Failed"
                  : "CertVerify"}
              </span>
            </div>
          </div>

          {/* Body */}
          <div className="p-3">
            <div className="mb-2 flex items-center gap-2">
              <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <p className="truncate text-[11px] font-medium text-foreground">
                {fileName ?? "certificate.pdf"}
              </p>
            </div>

            {/* Hash lines (decorative, represent SHA-256) */}
            {[...Array(3)].map((_, i) => (
              <div
                key={i}
                className={cn(
                  "mb-1.5 h-1.5 rounded-full",
                  i === 0
                    ? "w-full bg-slate-200"
                    : i === 1
                    ? "w-3/4 bg-slate-100"
                    : "w-1/2 bg-slate-100"
                )}
              />
            ))}

            {fileSize !== undefined && (
              <p className="mt-2 text-[10px] text-muted-foreground">
                {formatFileSize(fileSize)}
              </p>
            )}
          </div>

          {/* Success/error overlay icon */}
          {(phase === "success" || phase === "error") && (
            <div className="absolute -right-2 -top-2 flex size-7 items-center justify-center rounded-full border-2 border-white bg-white shadow-md">
              {phase === "success" ? (
                <CheckCircle className="size-5 text-emerald-500" aria-hidden="true" />
              ) : (
                <AlertTriangle className="size-5 text-red-500" aria-hidden="true" />
              )}
            </div>
          )}
        </div>

        {/* Stage label */}
        {stageLabel && phase === "processing" && (
          <div className="flex items-center gap-2">
            <span
              className="inline-block size-1.5 animate-pulse rounded-full bg-[#007EA7]"
              aria-hidden="true"
            />
            <p className="text-[12px] font-medium text-[#007EA7]">{stageLabel}</p>
          </div>
        )}
        {phase === "success" && (
          <p className="text-[12px] font-medium text-emerald-600">
            Certificate registered successfully
          </p>
        )}
        {phase === "error" && (
          <p className="text-[12px] font-medium text-red-600">Registration failed</p>
        )}
      </div>
    </div>
  );
}
