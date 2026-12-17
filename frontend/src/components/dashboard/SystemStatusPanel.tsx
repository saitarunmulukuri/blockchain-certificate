/**
 * SystemStatusPanel — Real backend & blockchain health panel for Admin dashboard.
 * Uses the HealthContext (which polls /api/health every 30s).
 * Shows authoritative live status — no fabricated uptime percentages.
 */
import { Server, Link2, Database, RefreshCw, Shield } from "lucide-react";
import { useHealth } from "@/contexts/HealthContext";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/utils";
import type { DashboardStats } from "@/types";

interface StatusRowProps {
  icon: React.ElementType;
  label: string;
  status: "online" | "offline" | "checking" | "unknown" | "unavailable";
  detail: string;
}

function StatusRow({ icon: Icon, label, status, detail }: StatusRowProps) {
  const dotClass =
    status === "online"
      ? "bg-emerald-500"
      : status === "offline"
      ? "bg-red-500"
      : "bg-amber-400 animate-pulse";

  const labelClass =
    status === "online"
      ? "text-emerald-700"
      : status === "offline"
      ? "text-red-700"
      : "text-amber-700";

  return (
    <div className="flex items-center gap-3 py-3 border-b border-[#E2E8F0] last:border-0">
      <Icon className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-[#040F25]">{label}</p>
        <p className="text-[11px] text-slate-500 truncate">{detail}</p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <span className={cn("size-2 rounded-full", dotClass)} />
        <span className={cn("text-[11px] font-semibold capitalize", labelClass)}>
          {status === "unknown" || status === "checking" ? "Checking" : status}
        </span>
      </div>
    </div>
  );
}

interface SystemStatusPanelProps {
  stats: DashboardStats | null;
  onRefresh: () => void;
}

export function SystemStatusPanel({ stats, onRefresh }: SystemStatusPanelProps) {
  const { status, health, lastChecked, refresh: refreshHealth } = useHealth();

  const handleRefreshAll = () => {
    refreshHealth();
    onRefresh();
  };

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
        <div>
          <h3 className="text-sm font-semibold text-[#040F25]">System Status</h3>
          {lastChecked && (
            <p className="text-[11px] text-slate-400 mt-0.5">
              Last checked: {formatDate(lastChecked.toISOString())}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={handleRefreshAll}
          className={cn(
            "flex size-8 items-center justify-center rounded-lg border border-[#E2E8F0] text-slate-500 hover:bg-slate-50 transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
          )}
          aria-label="Refresh system status"
        >
          <RefreshCw className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Status rows */}
      <div className="px-5">
        <StatusRow
          icon={Server}
          label="Backend API"
          status={status === "online" ? "online" : status === "offline" ? "offline" : "checking"}
          detail={
            health
              ? `${health.service} v${health.version} — ${health.status}`
              : status === "offline"
              ? "Cannot reach /api/health"
              : "Checking health endpoint…"
          }
        />

        <StatusRow
          icon={Link2}
          label="Blockchain Node"
          status={
            stats?.blockchainConnected
              ? "online"
              : status === "offline"
              ? "offline"
              : "unknown"
          }
          detail={
            stats?.blockchainConnected
              ? `Smart contract deployed — ${stats.contractAddress ? `${stats.contractAddress.slice(0, 10)}…` : "address available"}`
              : stats !== null
              ? "Node unreachable or contract not deployed"
              : "Querying node…"
          }
        />

        <StatusRow
          icon={Database}
          label="Certificate Database"
          status={status === "online" ? "online" : status === "offline" ? "offline" : "unknown"}
          detail={
            stats !== null
              ? `${stats.totalRegistered} record${stats.totalRegistered !== 1 ? "s" : ""} — SQLite`
              : "Loading record count…"
          }
        />

        <StatusRow
          icon={Shield}
          label="Smart Contract"
          status={
            stats?.blockchainConnected
              ? "online"
              : stats !== null
              ? "unavailable"
              : "unknown"
          }
          detail={
            stats?.contractAddress
              ? `Address: ${stats.contractAddress.slice(0, 14)}…${stats.contractAddress.slice(-6)}`
              : stats !== null && !stats.blockchainConnected
              ? "Blockchain node not reachable"
              : "Resolving contract address…"
          }
        />
      </div>
    </div>
  );
}
