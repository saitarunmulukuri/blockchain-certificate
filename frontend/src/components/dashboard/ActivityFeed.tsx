/**
 * ActivityFeed — Real system activity feed from /api/activity.
 * Shared component used by Admin dashboard.
 * Role-based scoping enforced server-side.
 */
import {
  FilePlus,
  ShieldOff,
  ShieldCheck,
  Clock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDate, truncateHex } from "@/lib/utils";
import { ActivitySkeleton } from "./LoadingSkeletons";
import { ErrorState } from "./ErrorState";
import { EmptyState } from "./EmptyState";
import type { ActivityItem } from "@/types";

function getActivityIcon(type: ActivityItem["type"]) {
  switch (type) {
    case "REGISTRATION":
      return { Icon: FilePlus, bg: "bg-[#007EA7]/8 border-[#007EA7]/20", color: "text-[#007EA7]" };
    case "REVOCATION":
      return { Icon: ShieldOff, bg: "bg-red-50 border-red-200/60", color: "text-red-600" };
    case "VERIFICATION":
      return { Icon: ShieldCheck, bg: "bg-emerald-50 border-emerald-200/60", color: "text-emerald-600" };
  }
}

function getActivityBadge(type: ActivityItem["type"]) {
  switch (type) {
    case "REGISTRATION":
      return "bg-[#007EA7]/8 text-[#007EA7] ring-1 ring-[#007EA7]/20";
    case "REVOCATION":
      return "bg-red-50 text-red-700 ring-1 ring-red-200/60";
    case "VERIFICATION":
      return "bg-slate-100 text-slate-600 ring-1 ring-slate-200/60";
  }
}

interface ActivityFeedProps {
  activity: ActivityItem[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  limit?: number;
}

export function ActivityFeed({
  activity,
  isLoading,
  error,
  onRetry,
  limit = 8,
}: ActivityFeedProps) {
  const displayed = activity.slice(0, limit);

  if (isLoading) return <ActivitySkeleton rows={5} />;

  if (error) {
    return <ErrorState message={error} onRetry={onRetry} />;
  }

  if (displayed.length === 0) {
    return (
      <EmptyState
        icon={Clock}
        title="No activity yet"
        description="Certificate operations and audit records will appear here as transactions occur."
        compact={true}
      />
    );
  }

  return (
    <div className="divide-y divide-[#E2E8F0]">
      {displayed.map((item) => {
        const { Icon, bg, color } = getActivityIcon(item.type);
        return (
          <div
            key={item.id}
            className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 transition-colors"
          >
            <div
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-lg border",
                bg
              )}
            >
              <Icon className={cn("size-3.5", color)} aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-[#040F25]">
                {truncateHex(item.certificateId, 12, 6)}
              </p>
              <p className="text-[11px] text-slate-500">
                {item.user?.username
                  ? `${item.user.username} · `
                  : ""}
                {formatDate(item.timestamp)}
              </p>
            </div>
            <span
              className={cn(
                "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                getActivityBadge(item.type)
              )}
            >
              {item.type === "REGISTRATION"
                ? "Registered"
                : item.type === "REVOCATION"
                ? "Revoked"
                : "Verified"}
            </span>
          </div>
        );
      })}
    </div>
  );
}
