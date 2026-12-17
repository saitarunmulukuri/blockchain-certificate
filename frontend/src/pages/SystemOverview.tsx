import { Server, Link2, Database, Activity, RefreshCw, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHealth } from "@/contexts/HealthContext";
import { useCertificates } from "@/hooks/useCertificates";
import { StatCard } from "@/components/dashboard/StatCard";
import { cn, formatDate } from "@/lib/utils";

export default function SystemOverview() {
  const { status, health, lastChecked, refresh: refreshHealth } = useHealth();
  const { total, stats, isLoading: certsLoading } = useCertificates(100, 0);

  const statusColor =
    status === "online" ? "bg-emerald-500" :
    status === "offline" ? "bg-red-500" : "bg-amber-400";

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-bold text-foreground">System Overview</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Backend, blockchain, and registry status
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={refreshHealth}>
          <RefreshCw className="size-3.5" />
          Refresh status
        </Button>
      </div>

      {/* Live status cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        {/* Backend */}
        <div className="rounded-xl border border-border bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-[13px] font-medium text-muted-foreground">Backend API</p>
            <Server className="size-4 text-muted-foreground" aria-hidden="true" />
          </div>
          <div className="flex items-center gap-2 mb-1">
            <span className={cn("inline-flex size-2 rounded-full", statusColor)} />
            <span className="text-sm font-semibold capitalize text-foreground">
              {status === "unknown" ? "Checking…" : status}
            </span>
          </div>
          {health && (
            <p className="text-[12px] text-muted-foreground">
              {health.service} · v{health.version}
            </p>
          )}
          {lastChecked && (
            <p className="mt-1 text-[11px] text-muted-foreground">
              Checked {formatDate(lastChecked.toISOString())}
            </p>
          )}
        </div>

        {/* Blockchain */}
        <div className="rounded-xl border border-border bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-[13px] font-medium text-muted-foreground">Hardhat Node</p>
            <Link2 className="size-4 text-muted-foreground" aria-hidden="true" />
          </div>
          <div className="flex items-center gap-2 mb-1">
            <span className={cn("relative inline-flex size-2.5 rounded-full",
              status === "online" ? "bg-emerald-500" : "bg-slate-300"
            )} />
            <span className="text-sm font-semibold text-foreground">
              {status === "online" ? "Reachable" : "Unknown"}
            </span>
          </div>
          <p className="text-[12px] text-muted-foreground font-mono">http://127.0.0.1:8545</p>
          <p className="mt-1 text-[11px] text-muted-foreground">Ethereum JSON-RPC · ethers.js v6</p>
        </div>

        {/* Database */}
        <div className="rounded-xl border border-border bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-[13px] font-medium text-muted-foreground">SQLite Cache</p>
            <Database className="size-4 text-muted-foreground" aria-hidden="true" />
          </div>
          <div className="flex items-center gap-2 mb-1">
            <span className={cn("relative inline-flex size-2.5 rounded-full",
              status === "online" ? "bg-emerald-500" : "bg-slate-300"
            )} />
            <span className="text-sm font-semibold text-foreground">
              {status === "online" ? "Online" : "Unknown"}
            </span>
          </div>
          <p className="text-[12px] text-muted-foreground">node:sqlite (native)</p>
          <p className="mt-1 text-[11px] text-muted-foreground">Mirrors blockchain state</p>
        </div>
      </div>

      {/* Registry counts */}
      <div>
        <h2 className="mb-4 text-[20px] font-semibold text-foreground">Certificate Registry</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Total Registered" value={certsLoading ? "—" : total} icon={Activity} loading={certsLoading} color="blue" />
          <StatCard label="Active" value={certsLoading ? "—" : stats.active} icon={CheckCircle} loading={certsLoading} color="emerald" />
          <StatCard label="Revoked" value={certsLoading ? "—" : stats.revoked} icon={Server} loading={certsLoading} color="red" />
        </div>
        {!certsLoading && (
          <p className="mt-2 text-[12px] text-muted-foreground">
            * Active/revoked counts from first 100 records. Total count is server-accurate.
          </p>
        )}
      </div>

      {/* Architecture */}
      <div className="rounded-xl border border-border bg-white p-6">
        <h2 className="mb-4 text-base font-semibold text-foreground">System Architecture</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            { title: "Smart Contract", items: ["CertificateRegistry.sol", "OpenZeppelin base", "registerCertificate()", "revokeCertificate()", "verifyCertificate() — view"] },
            { title: "Backend API", items: ["Node.js + Express + TypeScript", "JWT auth (HS256)", "scrypt password hashing", "Multer file upload", "ethers.js v6 blockchain relay"] },
            { title: "Off-Chain Storage", items: ["Certificate files on server disk", "SQLite metadata cache", "SHA-256 hash derivation", "Verification audit log table"] },
            { title: "Frontend", items: ["React + Vite + TypeScript", "Tailwind CSS + shadcn/ui", "React Router v7", "Role-based UI (ADMIN/ISSUER/VERIFIER)"] },
          ].map(({ title, items }) => (
            <div key={title}>
              <p className="mb-2 text-[13px] font-semibold text-foreground">{title}</p>
              <ul className="flex flex-col gap-1">
                {items.map(item => (
                  <li key={item} className="flex items-center gap-2 text-[12px] text-muted-foreground">
                    <span className="size-1 shrink-0 rounded-full bg-[#007EA7]" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
