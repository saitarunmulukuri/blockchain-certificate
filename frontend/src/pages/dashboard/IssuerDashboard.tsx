/**
 * IssuerDashboard — Issuer workspace for certificate management.
 *
 * Sections:
 *  1. Header — personalized welcome, primary CTA (Register Certificate)
 *  2. My Certificate Stats — 3 stat cards (my total, active, revoked)
 *  3. My Certificate Table — searchable, filtered to issuer's own certs
 *  4. My Activity Feed — recent registrations/revocations by this issuer
 *  5. How CertVerify Works — security architecture overview
 *  6. Quick Actions — role-specific shortcuts
 *
 * Data is role-scoped server-side:
 *  - userMetrics from /api/dashboard/stats (ISSUER-scoped)
 *  - /api/certificates filters to issuer's own certificates
 *  - /api/activity shows only this issuer's operations
 */
import { Link } from "react-router-dom";
import {
  FilePlus,
  ShieldCheck,
  FileText,
  CheckCircle,
  XCircle,
  History,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useDashboardStats } from "@/hooks/useDashboardStats";
import { useCertificates } from "@/hooks/useCertificates";
import { useActivity } from "@/hooks/useActivity";
import { StatCard } from "@/components/dashboard/StatCard";
import { SectionHeader } from "@/components/dashboard/SectionHeader";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { CertificateTable } from "@/components/dashboard/CertificateTable";
import { ActivityFeed } from "@/components/dashboard/ActivityFeed";
import { cn } from "@/lib/utils";

export function IssuerDashboard() {
  const { user } = useAuth();

  // Role-scoped stats — backend adds userMetrics for ISSUER role
  const {
    stats: dashboardStats,
    isLoading: isStatsLoading,
    refresh: refreshStats,
  } = useDashboardStats();

  // My certificates (server filters by issuer_user_id via JWT)
  const {
    certificates,
    total,
    isLoading: isCertsLoading,
    error: certsError,
    refresh: refreshCerts,
  } = useCertificates(50, 0, user?.id);

  // My activity (server filters to ISSUER's own operations)
  const {
    activity,
    total: activityTotal,
    isLoading: isActivityLoading,
    error: activityError,
    refresh: refreshActivity,
  } = useActivity(15);

  const handleRefreshAll = () => {
    refreshStats();
    refreshCerts();
    refreshActivity();
  };

  // Synchronized counts: prevent 0 ?? total evaluation bug
  const derivedTotal = isCertsLoading ? 0 : total;
  const derivedActive = isCertsLoading ? 0 : certificates.filter((c) => !c.isRevoked).length;
  const derivedRevoked = isCertsLoading ? 0 : certificates.filter((c) => c.isRevoked).length;

  const myTotal = Math.max(dashboardStats?.userMetrics?.myTotal ?? 0, derivedTotal);
  const myActive = Math.max(dashboardStats?.userMetrics?.myActive ?? 0, derivedActive);
  const myRevoked = Math.max(dashboardStats?.userMetrics?.myRevoked ?? 0, derivedRevoked);

  return (
    <div className="w-full flex flex-col gap-8">
      {/* ── 1. Page Header ── */}
      <DashboardHeader
        title={`Welcome back, ${user?.username ?? "Issuer"}`}
        subtitle="Issue and manage verified certificates from your workspace."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={isStatsLoading || isCertsLoading}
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
                  (isStatsLoading || isCertsLoading) && "animate-spin"
                )}
                aria-hidden="true"
              />
              Refresh
            </button>
            <Link
              to="/issuer/register"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#007EA7] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#006A8E] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
            >
              <FilePlus className="size-4" aria-hidden="true" />
              Register Certificate
            </Link>
          </div>
        }
      />

      {/* ── 2. My Certificate Stats ── */}
      <section aria-label="My certificate statistics">
        <SectionHeader
          title="My Certificates"
          description="Authoritative counts for certificates issued under your account"
        />
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <StatCard
            label="Total Issued"
            value={isStatsLoading || isCertsLoading ? "—" : (myTotal ?? 0)}
            icon={FileText}
            loading={isStatsLoading || isCertsLoading}
            color="blue"
            description="Registered certificates by you"
          />
          <StatCard
            label="Active"
            value={isStatsLoading || isCertsLoading ? "—" : (myActive ?? 0)}
            icon={CheckCircle}
            loading={isStatsLoading || isCertsLoading}
            color="emerald"
            description="Not revoked"
          />
          <StatCard
            label="Revoked"
            value={isStatsLoading || isCertsLoading ? "—" : (myRevoked ?? 0)}
            icon={XCircle}
            loading={isStatsLoading || isCertsLoading}
            color="red"
            description="Revoked on-chain"
          />
        </div>
      </section>

      {/* ── 3. My Certificate Table + Activity Feed ── */}
      <section aria-label="My certificates and recent activity">
        <div className="grid gap-6 grid-cols-1 lg:grid-cols-[1.65fr_1fr]">
          {/* Certificate Table */}
          <div>
            <SectionHeader
              title="Recent Certificates"
              description={
                isCertsLoading
                  ? "Loading…"
                  : `${total} certificate${total !== 1 ? "s" : ""} registered by you`
              }
              action={
                <Link
                  to="/issuer/certificates"
                  className="text-xs font-semibold text-[#007EA7] hover:underline"
                >
                  View all
                </Link>
              }
            />
            <div className="mt-4">
              <CertificateTable
                certificates={certificates}
                isLoading={isCertsLoading}
                error={certsError}
                onRetry={refreshCerts}
                showIssuerColumn={false}
                emptyActionLabel="Register your first certificate"
                emptyActionTo="/issuer/register"
                viewAllTo="/issuer/certificates"
                limit={8}
              />
            </div>
          </div>

          {/* Activity Feed — right column */}
          <div>
            <SectionHeader
              title="Recent Activity"
              description={
                isActivityLoading
                  ? "Loading…"
                  : activityTotal > 0
                  ? `${activityTotal} event${activityTotal !== 1 ? "s" : ""}`
                  : "Your certificate operations"
              }
            />
            <div className="mt-4 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-sm">
              <ActivityFeed
                activity={activity}
                isLoading={isActivityLoading}
                error={activityError}
                onRetry={refreshActivity}
                limit={8}
              />
            </div>
          </div>
        </div>
      </section>

      {/* ── 4. Quick Actions ── */}
      <section aria-label="Quick actions">
        <SectionHeader title="Quick Actions" />
        <div className="mt-4 grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            to="/issuer/register"
            className={cn(
              "flex items-center gap-4 rounded-xl border border-[#E2E8F0] bg-white p-4 transition-colors shadow-sm",
              "hover:border-[#007EA7]/30 hover:bg-[#007EA7]/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
            )}
          >
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-[#007EA7]/20 bg-[#007EA7]/8">
              <FilePlus className="size-5 text-[#007EA7]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#040F25]">
                Register Certificate
              </p>
              <p className="text-[12px] text-slate-500 leading-relaxed">
                Upload a document and register its SHA-256 hash on the
                blockchain
              </p>
            </div>
          </Link>
          <Link
            to="/verify"
            className={cn(
              "flex items-center gap-4 rounded-xl border border-[#E2E8F0] bg-white p-4 transition-colors shadow-sm",
              "hover:border-[#007EA7]/30 hover:bg-[#007EA7]/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
            )}
          >
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-emerald-200/60 bg-emerald-50">
              <ShieldCheck className="size-5 text-emerald-600" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#040F25]">
                Verify Certificate
              </p>
              <p className="text-[12px] text-slate-500 leading-relaxed">
                Upload a document to verify its authenticity against the
                blockchain
              </p>
            </div>
          </Link>
          <Link
            to="/verifier/history"
            className={cn(
              "flex items-center gap-4 rounded-xl border border-[#E2E8F0] bg-white p-4 transition-colors shadow-sm",
              "hover:border-[#007EA7]/30 hover:bg-[#007EA7]/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
            )}
          >
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100">
              <History className="size-5 text-slate-600" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#040F25]">
                Verification History
              </p>
              <p className="text-[12px] text-slate-500 leading-relaxed">
                Browse your complete certificate verification audit log
              </p>
            </div>
          </Link>
          <Link
            to="/issuer/certificates"
            className={cn(
              "flex items-center gap-4 rounded-xl border border-[#E2E8F0] bg-white p-4 transition-colors shadow-sm",
              "hover:border-[#007EA7]/30 hover:bg-[#007EA7]/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
            )}
          >
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100">
              <FileText className="size-5 text-slate-600" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#040F25]">
                Certificate Registry
              </p>
              <p className="text-[12px] text-slate-500 leading-relaxed">
                Browse and manage all your registered certificates
              </p>
            </div>
          </Link>
        </div>
      </section>
    </div>
  );
}
