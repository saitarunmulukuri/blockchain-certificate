/**
 * AdminDashboard — Full system overview for administrators.
 *
 * Sections:
 *  1. Header — title, subtitle, refresh + quick-link actions
 *  2. System KPI stat grid — 4 real-data stat cards
 *  3. Two-column layout:
 *       Left  — Recent Activity feed (real /api/activity data)
 *       Right — System Status panel (real health + blockchain state)
 *  4. Certificate Table — searchable, filterable (all certs, admin columns)
 *  5. Quick Actions — navigation shortcuts to key platform features
 *
 * All data fetched from real backend endpoints. No fabricated statistics.
 */
import { Link } from "react-router-dom";
import {
  FileText,
  CheckCircle,
  XCircle,
  Users,
  ShieldCheck,
  FolderOpen,
  RefreshCw,
  Settings,
  FilePlus,
  BarChart3,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useDashboardStats } from "@/hooks/useDashboardStats";
import { useCertificates } from "@/hooks/useCertificates";
import { useActivity } from "@/hooks/useActivity";
import { StatCard } from "@/components/dashboard/StatCard";
import { SectionHeader } from "@/components/dashboard/SectionHeader";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { ActivityFeed } from "@/components/dashboard/ActivityFeed";
import { CertificateTable } from "@/components/dashboard/CertificateTable";
import { SystemStatusPanel } from "@/components/dashboard/SystemStatusPanel";
import { cn } from "@/lib/utils";

export function AdminDashboard() {
  const { user } = useAuth();

  // Real dashboard stats
  const {
    stats: dashboardStats,
    isLoading: isStatsLoading,
    refresh: refreshStats,
  } = useDashboardStats();

  // Certificate list (all certs — admin sees everything)
  const {
    certificates,
    total,
    isLoading: isCertsLoading,
    error: certsError,
    refresh: refreshCerts,
  } = useCertificates(50, 0);

  // Real activity feed
  const {
    activity,
    total: activityTotal,
    isLoading: isActivityLoading,
    error: activityError,
    refresh: refreshActivity,
  } = useActivity(20);

  const handleRefreshAll = () => {
    refreshStats();
    refreshCerts();
    refreshActivity();
  };

  // Synchronized counts: prevent 0 ?? total evaluation bug
  const derivedTotal = isCertsLoading ? 0 : total;
  const derivedActive = isCertsLoading ? 0 : certificates.filter((c) => !c.isRevoked).length;
  const derivedRevoked = isCertsLoading ? 0 : certificates.filter((c) => c.isRevoked).length;

  const totalRegistered = Math.max(dashboardStats?.totalRegistered ?? 0, derivedTotal);
  const activeCount = Math.max(dashboardStats?.active ?? 0, derivedActive);
  const revokedCount = Math.max(dashboardStats?.revoked ?? 0, derivedRevoked);

  return (
    <div className="w-full flex flex-col gap-8">
      {/* ── 1. Page Header ── */}
      <DashboardHeader
        title="System Overview"
        subtitle={`System overview and platform management — ${user?.username ?? "Admin"}`}
        actions={
          <>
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
              to="/admin/certificates"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#007EA7] px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#006A8E] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
            >
              <FolderOpen className="size-3.5" aria-hidden="true" />
              All Certificates
            </Link>
          </>
        }
      />

      {/* ── 2. KPI Stat Grid ── */}
      <section aria-label="Platform statistics">
        <SectionHeader title="Platform Statistics" />
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total Registered"
            value={
              isStatsLoading && isCertsLoading
                ? "—"
                : totalRegistered
            }
            icon={FileText}
            loading={isStatsLoading && isCertsLoading}
            color="blue"
            description={
              dashboardStats?.methods
                ? `${dashboardStats.methods.blockchain} Chain · ${dashboardStats.methods.database} DB`
                : "Blockchain & Database"
            }
          />
          <StatCard
            label="Active"
            value={
              isStatsLoading && isCertsLoading ? "—" : activeCount
            }
            icon={CheckCircle}
            loading={isStatsLoading && isCertsLoading}
            color="emerald"
            description="Not revoked"
          />
          <StatCard
            label="Revoked"
            value={
              isStatsLoading && isCertsLoading ? "—" : revokedCount
            }
            icon={XCircle}
            loading={isStatsLoading && isCertsLoading}
            color="red"
            description="Revoked records"
          />
          <StatCard
            label="Active Issuers"
            value={
              isStatsLoading ? "—" : dashboardStats?.totalIssuers ?? "—"
            }
            icon={Users}
            loading={isStatsLoading}
            color="blue"
            description="Authorized issuers"
          />
        </div>
        <div className="mt-4 grid gap-4 grid-cols-1 sm:grid-cols-3">
          <StatCard
            label="Total Verifications"
            value={
              isStatsLoading ? "—" : dashboardStats?.totalVerifications ?? "—"
            }
            icon={ShieldCheck}
            loading={isStatsLoading}
            color="blue"
            description="Completed checks"
          />
          <StatCard
            label="Active Verifiers"
            value={
              isStatsLoading ? "—" : dashboardStats?.totalVerifiers ?? "—"
            }
            icon={Users}
            loading={isStatsLoading}
            color="slate"
            description="Authorized verifiers"
          />
          <StatCard
            label="Total Users"
            value={
              isStatsLoading
                ? "—"
                : dashboardStats
                ? (dashboardStats.totalIssuers ?? 0) +
                  (dashboardStats.totalVerifiers ?? 0)
                : "—"
            }
            icon={BarChart3}
            loading={isStatsLoading}
            color="slate"
            description="Total platform users"
          />
        </div>
      </section>

      {/* ── 4. Activity Feed + System Status ── */}
      <section aria-label="Activity and system status">
        <div className="grid gap-6 grid-cols-1 lg:grid-cols-[1.65fr_1fr]">
          {/* Activity Feed */}
          <div>
            <SectionHeader
              title="Recent Activity"
              description={
                isActivityLoading
                  ? "Loading activity…"
                  : activityTotal > 0
                  ? `${activityTotal} recent event${activityTotal !== 1 ? "s" : ""}`
                  : "Recent certificate operations across the system"
              }
            />
            <div className="mt-4 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-sm">
              <ActivityFeed
                activity={activity}
                isLoading={isActivityLoading}
                error={activityError}
                onRetry={refreshActivity}
                limit={10}
              />
            </div>
          </div>

          {/* System Status */}
          <div>
            <SectionHeader title="System Status" />
            <div className="mt-4">
              <SystemStatusPanel
                stats={dashboardStats}
                onRefresh={refreshStats}
              />
            </div>
          </div>
        </div>
      </section>

      {/* ── 5. Certificate Table ── */}
      <section aria-label="Certificate registry">
        <SectionHeader
          title="Certificate Registry"
          description={
            isCertsLoading
              ? "Loading certificates…"
              : `${total} certificate${total !== 1 ? "s" : ""} registered in the system`
          }
          action={
            <Link
              to="/admin/certificates"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#007EA7] hover:underline"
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
            showIssuerColumn
            limit={10}
          />
        </div>
      </section>

      {/* ── 6. Quick Actions ── */}
      <section aria-label="Quick actions">
        <SectionHeader title="Quick Actions" />
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              to: "/admin/certificates",
              icon: FolderOpen,
              label: "Certificate Registry",
              desc: "Browse and manage all registered certificates",
              iconBg: "bg-[#007EA7]/8 border-[#007EA7]/20 text-[#007EA7]",
            },
            {
              to: "/issuer/register",
              icon: FilePlus,
              label: "Register Certificate",
              desc: "Issue a new blockchain-registered certificate",
              iconBg: "bg-slate-100 border-slate-200 text-slate-600",
            },
            {
              to: "/verify",
              icon: ShieldCheck,
              label: "Verify Certificate",
              desc: "Check certificate authenticity against the blockchain",
              iconBg: "bg-emerald-50 border-emerald-200/60 text-emerald-600",
            },
            {
              to: "/admin/issuers",
              icon: Settings,
              label: "User Management",
              desc: "Create and manage issuer and verifier accounts",
              iconBg: "bg-slate-100 border-slate-200 text-slate-600",
            },
          ].map(({ to, icon: Icon, label, desc, iconBg }) => (
            <Link
              key={to}
              to={to}
              className={cn(
                "flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 transition-colors shadow-sm",
                "hover:border-[#007EA7]/30 hover:bg-[#007EA7]/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
              )}
            >
              <div
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-lg border",
                  iconBg
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#040F25]">{label}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                  {desc}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
