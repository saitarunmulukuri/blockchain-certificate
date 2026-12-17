/**
 * TableSkeleton — Shared loading skeleton for data tables.
 * Renders a consistent row-based loading state across all dashboards.
 */
import { Skeleton } from "@/components/ui/skeleton";

interface TableSkeletonProps {
  rows?: number;
  columns?: number;
}

export function TableSkeleton({ rows = 5, columns = 4 }: TableSkeletonProps) {
  return (
    <div className="divide-y divide-[#E2E8F0]">
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <div
          key={rowIdx}
          className="flex items-center gap-4 px-4 py-3"
        >
          {Array.from({ length: columns }).map((_, colIdx) => (
            <Skeleton
              key={colIdx}
              className={[
                colIdx === 0 ? "h-3.5 w-32" : "",
                colIdx === 1 ? "h-3.5 w-24" : "",
                colIdx === 2 ? "h-5 w-16 rounded-md" : "",
                colIdx === 3 ? "h-3.5 w-20" : "",
                colIdx >= 4  ? "h-3.5 w-16" : "",
              ]
                .filter(Boolean)
                .join(" ")}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Minimal row skeleton for simple activity list */
export function ActivitySkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-[#E2E8F0]">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <Skeleton className="size-8 rounded-lg shrink-0" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-48" />
            <Skeleton className="h-3 w-28" />
          </div>
          <Skeleton className="h-5 w-16 rounded-md shrink-0" />
        </div>
      ))}
    </div>
  );
}

/** Single stat card loading skeleton */
export function StatCardSkeleton() {
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-8 w-16 mt-2" />
          <Skeleton className="h-3 w-32" />
        </div>
        <Skeleton className="size-10 rounded-lg shrink-0" />
      </div>
    </div>
  );
}
