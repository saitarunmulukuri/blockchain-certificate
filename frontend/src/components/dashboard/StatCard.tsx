import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

interface StatCardProps {
  label: string;
  value: number | string;
  icon: LucideIcon;
  loading?: boolean;
  /** Optional accent colour for the icon */
  color?: "blue" | "emerald" | "amber" | "red" | "slate";
  description?: string;
}

const iconColorMap = {
  blue:    "text-[#007EA7]",
  emerald: "text-emerald-600",
  amber:   "text-amber-600",
  red:     "text-red-600",
  slate:   "text-slate-400",
};

export function StatCard({
  label,
  value,
  icon: Icon,
  loading = false,
  color = "blue",
  description,
}: StatCardProps) {
  return (
    <div className="rounded-xl border border-border bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
          {loading ? (
            <Skeleton className="mt-2 h-8 w-20" />
          ) : (
            <p className="mt-1 text-[30px] font-bold leading-none tracking-tight text-foreground">
              {value}
            </p>
          )}
          {description && !loading && (
            <p className="mt-1 text-[12px] text-muted-foreground">{description}</p>
          )}
        </div>
        <Icon className={cn("size-5 shrink-0 mt-0.5", iconColorMap[color])} aria-hidden="true" />
      </div>
    </div>
  );
}
