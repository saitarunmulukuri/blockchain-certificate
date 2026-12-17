import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  Activity as ActivityIcon,
  FilePlus,
  ShieldOff,
  CheckCircle,
  XCircle,
  AlertTriangle,
  HelpCircle,
  Link2,
  RefreshCw,
  Filter,
} from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { SectionHeader } from "@/components/dashboard/SectionHeader";
import { ErrorState } from "@/components/dashboard/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate, truncateHex } from "@/lib/utils";
import type { ActivityItem } from "@/types";

export default function Activity() {
  const { get } = useApi();
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<string>("ALL");

  const fetchActivity = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const queryParam = typeFilter !== "ALL" ? `?type=${typeFilter}` : "";
      const res = await get<{ activity: ActivityItem[]; total: number }>(
        `/api/activity${queryParam}`
      );
      if (res.success) {
        setActivity(Array.isArray(res.data?.activity) ? res.data.activity : []);
        setTotal(res.data?.total ?? 0);
      } else {
        setError(res.error?.message || "Failed to load activity logs.");
      }
    } catch {
      setError("An unexpected network error occurred while loading activity.");
    } finally {
      setIsLoading(false);
    }
  }, [get, typeFilter]);

  useEffect(() => {
    fetchActivity();
  }, [fetchActivity]);

  return (
    <div className="flex flex-col gap-6">
      {/* ── Page Header ── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-[30px] font-bold text-foreground">Activity</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Audit log of certificate registrations, revocations, and verification checks.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchActivity} disabled={isLoading}>
          <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* ── Filter Bar ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-white p-4">
        <div className="flex items-center gap-2">
          <Filter className="size-4 text-muted-foreground" />
          <span className="text-xs font-semibold text-foreground">Filter Events:</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[
            { label: "All Events", value: "ALL" },
            { label: "Registrations", value: "REGISTRATION" },
            { label: "Revocations", value: "REVOCATION" },
            { label: "Verifications", value: "VERIFICATION" },
          ].map((tab) => (
            <button
              key={tab.value}
              onClick={() => setTypeFilter(tab.value)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                typeFilter === tab.value
                  ? "bg-[#040F25] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Activity Timeline List ── */}
      <div className="rounded-xl border border-border bg-white">
        <div className="border-b border-border px-6 py-4">
          <SectionHeader
            title="Activity History"
            description={`Showing ${activity.length} of ${total} recorded event${total !== 1 ? "s" : ""}`}
          />
        </div>

        {isLoading ? (
          <div className="divide-y divide-border">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-6 py-4">
                <Skeleton className="size-10 rounded-lg" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3 w-64" />
                </div>
                <Skeleton className="h-6 w-16 rounded" />
              </div>
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={fetchActivity} />
        ) : activity.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <ActivityIcon className="size-10 text-muted-foreground/30" />
            <p className="text-sm font-medium text-foreground">No activity recorded yet</p>
            <p className="text-xs text-muted-foreground">
              {typeFilter !== "ALL"
                ? "No events found matching this filter."
                : "Register or verify a certificate to generate audit activity."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {activity.map((item) => {
              // Icon and styling based on event type and outcome
              let Icon = ActivityIcon;
              let iconBg = "bg-slate-100";
              let iconColor = "text-slate-600";

              if (item.type === "REGISTRATION") {
                Icon = FilePlus;
                iconBg = "bg-blue-50";
                iconColor = "text-[#007EA7]";
              } else if (item.type === "REVOCATION") {
                Icon = ShieldOff;
                iconBg = "bg-red-50";
                iconColor = "text-red-600";
              } else if (item.type === "VERIFICATION") {
                if (item.outcome === "VALID") {
                  Icon = CheckCircle;
                  iconBg = "bg-emerald-50";
                  iconColor = "text-emerald-600";
                } else if (item.outcome === "TAMPERED") {
                  Icon = AlertTriangle;
                  iconBg = "bg-amber-50";
                  iconColor = "text-amber-600";
                } else if (item.outcome === "REVOKED") {
                  Icon = XCircle;
                  iconBg = "bg-red-50";
                  iconColor = "text-red-600";
                } else {
                  Icon = HelpCircle;
                  iconBg = "bg-slate-100";
                  iconColor = "text-slate-500";
                }
              }

              return (
                <div
                  key={item.id}
                  className="flex items-center gap-4 px-6 py-4 transition-colors hover:bg-slate-50/50"
                >
                  <div className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${iconBg}`}>
                    <Icon className={`size-5 ${iconColor}`} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        to={`/certificates/${encodeURIComponent(item.certificateId)}`}
                        className="font-semibold text-foreground hover:text-[#007EA7] hover:underline"
                      >
                        {item.certificateId}
                      </Link>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                        {item.type}
                      </span>
                    </div>

                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {item.description}
                      {item.user && ` · ${item.user.username} (${item.user.role ?? "User"})`}
                      {item.txHash && (
                        <span className="ml-2 inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
                          <Link2 className="size-3" />
                          tx: {truncateHex(item.txHash, 10, 6)}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    {item.outcome ? (
                      <Badge
                        variant={
                          item.outcome === "VALID"
                            ? "success"
                            : item.outcome === "TAMPERED"
                            ? "warning"
                            : item.outcome === "REVOKED"
                            ? "destructive"
                            : "outline"
                        }
                      >
                        {item.outcome}
                      </Badge>
                    ) : item.type === "REGISTRATION" ? (
                      <Badge variant="success">Registered</Badge>
                    ) : (
                      <Badge variant="destructive">Revoked</Badge>
                    )}

                    <span className="text-[11px] text-muted-foreground">
                      {formatDate(item.timestamp)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
