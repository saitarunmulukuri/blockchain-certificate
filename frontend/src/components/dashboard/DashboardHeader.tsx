/**
 * DashboardHeader — Shared page header for all three role dashboards.
 * Maintains identical visual structure across Admin, Issuer, and Verifier.
 */
import { cn } from "@/lib/utils";

interface DashboardHeaderProps {
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
  className?: string;
}

export function DashboardHeader({
  title,
  subtitle,
  actions,
  className,
}: DashboardHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between",
        className
      )}
    >
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-[#040F25]">
          {title}
        </h1>
        <p className="mt-1 text-sm text-slate-500 leading-relaxed max-w-xl">
          {subtitle}
        </p>
      </div>
      {actions && (
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      )}
    </div>
  );
}
