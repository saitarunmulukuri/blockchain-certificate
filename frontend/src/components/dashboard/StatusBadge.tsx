/**
 * StatusBadge — A restrained inline status indicator for certificate status,
 * verification outcomes, and system states. Used consistently across all dashboards.
 */
import { cn } from "@/lib/utils";
import type { VerificationStatus } from "@/types";

type StatusVariant =
  | "active"
  | "revoked"
  | "valid"
  | "tampered"
  | "not_found"
  | "online"
  | "offline"
  | "unknown"
  | "registration"
  | "verification"
  | "revocation";

const VARIANT_STYLES: Record<StatusVariant, string> = {
  active:       "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  revoked:      "bg-red-50 text-red-700 border-red-200/80",
  valid:        "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  tampered:     "bg-amber-50 text-amber-700 border-amber-200/80",
  not_found:    "bg-slate-100 text-slate-600 border-slate-200/80",
  online:       "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  offline:      "bg-red-50 text-red-700 border-red-200/80",
  unknown:      "bg-amber-50 text-amber-700 border-amber-200/80",
  registration: "bg-[#007EA7]/8 text-[#007EA7] border-[#007EA7]/20",
  verification: "bg-slate-100 text-slate-600 border-slate-200/80",
  revocation:   "bg-red-50 text-red-700 border-red-200/80",
};

const VARIANT_DOTS: Record<StatusVariant, string> = {
  active:       "bg-emerald-500",
  revoked:      "bg-red-500",
  valid:        "bg-emerald-500",
  tampered:     "bg-amber-500",
  not_found:    "bg-slate-400",
  online:       "bg-emerald-500",
  offline:      "bg-red-500",
  unknown:      "bg-amber-400",
  registration: "bg-[#007EA7]",
  verification: "bg-slate-400",
  revocation:   "bg-red-500",
};

interface StatusBadgeProps {
  variant: StatusVariant;
  label: string;
  className?: string;
  showDot?: boolean;
}

export function StatusBadge({
  variant,
  label,
  className,
  showDot = false,
}: StatusBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium select-none",
        VARIANT_STYLES[variant],
        className
      )}
    >
      {showDot && (
        <span
          className={cn("size-1.5 rounded-full shrink-0", VARIANT_DOTS[variant])}
          aria-hidden="true"
        />
      )}
      {label}
    </span>
  );
}

/** Map a verification outcome string to the appropriate StatusBadge variant */
export function verificationStatusVariant(
  outcome: VerificationStatus | string
): StatusVariant {
  switch (outcome) {
    case "VALID":      return "valid";
    case "TAMPERED":   return "tampered";
    case "REVOKED":    return "revoked";
    case "NOT_FOUND":  return "not_found";
    default:           return "unknown";
  }
}
