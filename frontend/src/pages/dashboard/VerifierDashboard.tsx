/**
 * VerifierDashboard — Verification workspace for verifiers.
 *
 * Sections:
 *  1. Header — personalized welcome, "Check Certificate" + "My History" CTAs
 *  2. Registry Overview Stat Grid — 4 stat cards (total, active, revoked, my verifications)
 *  3. My Verification History Table — real /api/verification-logs data
 *  4. Verification Workflow — step-by-step educational panel (accurate, not decorative)
 *  5. Possible Results — four authoritative verification outcomes
 *  6. Primary CTA Banner — prominent "Start a Verification" link
 *
 * Data is role-scoped server-side:
 *  - userMetrics.myVerifications from /api/dashboard/stats (VERIFIER-scoped)
 *  - /api/verification-logs scoped to this verifier's own records
 *  - Registry stats (totalRegistered, active, revoked) are system-wide to give context
 */
import { Link } from "react-router-dom";
import {
  ShieldCheck,
  FileSearch,
  CheckCircle,
  XCircle,
  History,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useDashboardStats } from "@/hooks/useDashboardStats";
import { useVerificationLogs } from "@/hooks/useVerificationLogs";
import { StatCard } from "@/components/dashboard/StatCard";
import { SectionHeader } from "@/components/dashboard/SectionHeader";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { VerificationTable } from "@/components/dashboard/VerificationTable";
import { cn } from "@/lib/utils";

export function VerifierDashboard() {
  const { user } = useAuth();

  // Role-scoped stats — backend adds userMetrics.myVerifications for VERIFIER
  const {
    stats: dashboardStats,
    isLoading: isStatsLoading,
    refresh: refreshStats,
  } = useDashboardStats();

  // Real verification logs — scoped to this verifier server-side
  const {
    logs,
    total: logsTotal,
    isLoading: isLogsLoading,
    error: logsError,
    refresh: refreshLogs,
  } = useVerificationLogs(15);

  const handleRefreshAll = () => {
    refreshStats();
    refreshLogs();
  };

  const regTotal = dashboardStats?.totalRegistered;
  const regActive = dashboardStats?.active;
  const regRevoked = dashboardStats?.revoked;
  const myVerifications = Math.max(dashboardStats?.userMetrics?.myVerifications ?? 0, logsTotal);

  return (
    <div className="w-full flex flex-col gap-8">
      {/* ── 1. Page Header ── */}
      <DashboardHeader
        title={`Welcome back, ${user?.username ?? "Verifier"}`}
        subtitle="Verify the authenticity of certificates against the immutable blockchain ledger."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={isStatsLoading || isLogsLoading}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-slate-600 shadow-sm transition-colors",
                "hover:border-[#007EA7]/30 hover:text-[#007EA7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]",
                "disabled:opacity-50 disabled:cursor-not-allowed"
              )}
              aria-label="Refresh dashboard data"
            >
              <RefreshCw
                className={cn(
                  "size-3.5",
                  (isStatsLoading || isLogsLoading) && "animate-spin"
                )}
                aria-hidden="true"
              />
              Refresh
            </button>
            <Link
              to="/verifier/history"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-slate-600 shadow-sm hover:border-[#007EA7]/30 hover:text-[#007EA7] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
            >
              <History className="size-3.5" aria-hidden="true" />
              My History
            </Link>
            <Link
              to="/verify"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#007EA7] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#006A8E] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
            >
              <FileSearch className="size-4" aria-hidden="true" />
              Check Certificate
            </Link>
          </div>
        }
      />

      {/* ── 2. Registry Overview Stats ── */}
      <section aria-label="Registry overview statistics">
        <SectionHeader
          title="Registry Overview"
          description={
            isStatsLoading
              ? "Loading registry statistics…"
              : regTotal !== undefined
              ? `${regTotal.toLocaleString()} certificate${regTotal !== 1 ? "s" : ""} registered in the system (authoritative)`
              : "System-wide certificate registry"
          }
        />
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total Registered"
            value={isStatsLoading ? "—" : (regTotal ?? "—")}
            icon={ShieldCheck}
            loading={isStatsLoading}
            color="blue"
            description="Authoritative on-chain ledger"
          />
          <StatCard
            label="Active"
            value={isStatsLoading ? "—" : (regActive ?? "—")}
            icon={CheckCircle}
            loading={isStatsLoading}
            color="emerald"
            description="Not revoked"
          />
          <StatCard
            label="Revoked"
            value={isStatsLoading ? "—" : (regRevoked ?? "—")}
            icon={XCircle}
            loading={isStatsLoading}
            color="red"
            description="Revoked on blockchain"
          />
          <StatCard
            label="My Verifications"
            value={isStatsLoading ? "—" : (myVerifications ?? 0)}
            icon={History}
            loading={isStatsLoading}
            color="blue"
            description="Audit records generated by you"
          />
        </div>
      </section>

      {/* ── 3. Verification History & Verification Action Section ── */}
      <section aria-label="Verification history and launch action">
        <div className="grid gap-6 grid-cols-1 lg:grid-cols-[1.65fr_1fr]">
          {/* Left: Verification History Table */}
          <div>
            <SectionHeader
              title="My Verification History"
              description={
                isLogsLoading
                  ? "Loading records…"
                  : logsTotal > 0
                  ? `${logsTotal} verification${logsTotal !== 1 ? "s" : ""} performed by you`
                  : "All verification checks you have performed"
              }
            />
            <div className="mt-4">
              <VerificationTable
                logs={logs}
                isLoading={isLogsLoading}
                error={logsError}
                onRetry={refreshLogs}
                showRequesterColumn={false}
                limit={10}
              />
            </div>
          </div>

          {/* Right: Primary Verification CTA & Workflow Highlights */}
          <div>
            <SectionHeader
              title="Verification Action"
              description="Check authenticity on-chain"
            />
            <div className="mt-4 flex flex-col gap-4">
              {/* Primary Action Card */}
              <div className="rounded-xl border border-[#007EA7]/25 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#007EA7] shadow-sm">
                    <ShieldCheck className="size-5 text-white" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#040F25]">
                      Verify Certificate
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Verify authenticity on the blockchain
                    </p>
                  </div>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-slate-600">
                  Upload a certificate document (PDF or image) to compare its SHA-256 fingerprint directly against the immutable blockchain registry.
                </p>

                <div className="mt-4">
                  <Link
                    to="/verify"
                    className={cn(
                      "flex w-full items-center justify-center gap-2 rounded-lg bg-[#007EA7] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors",
                      "hover:bg-[#006A8E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
                    )}
                  >
                    <FileSearch className="size-4" aria-hidden="true" />
                    <span>Check Certificate Now</span>
                  </Link>
                </div>
              </div>

              {/* Verification Checklist Card */}
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
                <p className="text-xs font-semibold text-[#040F25]">
                  Verification Criteria
                </p>
                <div className="mt-3 flex flex-col gap-2.5 text-xs text-slate-600">
                  <div className="flex items-start gap-2">
                    <CheckCircle className="size-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    <span><strong>Integrity:</strong> Document hash must match on-chain record</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle className="size-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    <span><strong>Status:</strong> Certificate must not be marked revoked</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle className="size-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    <span><strong>Provenance:</strong> Registered by verified issuing entity</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
