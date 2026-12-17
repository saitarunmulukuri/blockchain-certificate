/**
 * EmptyState — Consistent empty state for dashboard data sections.
 * Used across all three role dashboards when no data is available.
 */
import type { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  actionTo?: string;
  className?: string;
  compact?: boolean;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  actionTo,
  className,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "gap-2.5 py-6 px-4" : "gap-3 py-12",
        className
      )}
    >
      <Icon
        className={cn(compact ? "size-6" : "size-8", "text-slate-300")}
        aria-hidden="true"
        strokeWidth={1.5}
      />
      <div>
        <p className="text-sm font-semibold text-[#040F25]">{title}</p>
        <p className="mt-0.5 max-w-xs text-xs text-slate-500 leading-relaxed">
          {description}
        </p>
      </div>
      {actionLabel && actionTo && (
        <Link
          to={actionTo}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg bg-[#007EA7] px-3 py-1.5 text-xs font-semibold text-white shadow-sm",
            "hover:bg-[#006A8E] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
          )}
        >
          {actionLabel}
        </Link>
      )}
    </div>
  );
}
