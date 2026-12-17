/**
 * RoleBadge — Unified, restrained role indicator across the CertVerify frontend.
 *
 * Requirements:
 * - Consistent height, typography, padding, border radius, and visual weight.
 * - Subtle and visually secondary to the user's name.
 * - Never styled like a primary CTA or oversized pill.
 * - Supports light (default) and dark themes for consistent contrast.
 */
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types";

export interface RoleBadgeProps {
  role: UserRole | string;
  className?: string;
  /**
   * "light" (default) for white/slate card backgrounds
   * "dark" for the deep dark sidebar (#040F25)
   */
  theme?: "light" | "dark";
}

const ROLE_STYLES_LIGHT: Record<string, string> = {
  ADMIN: "bg-purple-50 text-purple-700 border-purple-200/80",
  ISSUER: "bg-sky-50 text-[#007EA7] border-sky-200/80",
  VERIFIER: "bg-slate-100 text-slate-700 border-slate-200/80",
};

const ROLE_STYLES_DARK: Record<string, string> = {
  ADMIN: "bg-purple-950/60 text-purple-300 border-purple-800/60",
  ISSUER: "bg-sky-950/60 text-sky-300 border-sky-800/60",
  VERIFIER: "bg-slate-800/60 text-slate-300 border-slate-700/60",
};

export function RoleBadge({ role, className, theme = "light" }: RoleBadgeProps) {
  const normalized = (role || "").toUpperCase();
  const styles = theme === "dark" ? ROLE_STYLES_DARK : ROLE_STYLES_LIGHT;
  const colorClasses =
    styles[normalized] ??
    (theme === "dark"
      ? "bg-slate-800/60 text-slate-300 border-slate-700/60"
      : "bg-slate-100 text-slate-700 border-slate-200/80");

  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider select-none leading-none",
        colorClasses,
        className
      )}
    >
      {normalized}
    </span>
  );
}
