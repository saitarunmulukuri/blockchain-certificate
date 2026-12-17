import { useNavigate } from "react-router-dom";
import {
  User, Shield, LogOut, Info, Server, Key,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { useAuth } from "@/contexts/AuthContext";
import { useHealth } from "@/contexts/HealthContext";
import { formatDate } from "@/lib/utils";

export default function Settings() {
  const { user, logout } = useAuth();
  const { status, health, lastChecked } = useHealth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#040F25]">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Account information and application settings
        </p>
      </div>

      {/* Account */}
      <Section icon={User} title="Account">
        <div className="divide-y divide-border">
          <SettingRow label="Username" value={user?.username ?? "—"} />
          <SettingRow label="Email" value={user?.email ?? "—"} />
          <SettingRow
            label="Role"
            value={user ? <RoleBadge role={user.role} /> : "—"}
          />
          <SettingRow label="Account Status" value={user?.isActive ? "Active" : "Inactive"} />
        </div>
      </Section>

      {/* Security */}
      <Section icon={Shield} title="Security">
        <div className="divide-y divide-border">
          <SettingRow label="Authentication" value="JWT Bearer Token (HS256)" />
          <SettingRow label="Password Hashing" value="Node.js scrypt" />
          <SettingRow label="Token Storage" value="Browser localStorage" />
          <SettingRow
            label="Session"
            value={
              <Button variant="outline" size="sm" onClick={handleLogout}>
                <LogOut className="size-3.5" />
                Sign out
              </Button>
            }
          />
        </div>
        <div className="border-t border-border px-5 py-3">
          <p className="text-[12px] text-muted-foreground">
            <Key className="mr-1 inline size-3" aria-hidden="true" />
            Your session token is stored locally. Signing out clears it immediately.
            The token expires according to the server-configured <code className="rounded bg-muted px-1 font-mono text-[11px]">JWT_EXPIRES_IN</code> setting.
          </p>
        </div>
      </Section>

      {/* System */}
      <Section icon={Server} title="System">
        <div className="divide-y divide-border">
          <SettingRow label="Backend Status" value={
            <span className={
              status === "online" ? "text-emerald-600 font-medium" :
              status === "offline" ? "text-red-600 font-medium" : "text-muted-foreground"
            }>
              {status === "online" ? "Online" : status === "offline" ? "Offline" : "Checking…"}
            </span>
          } />
          {health && <SettingRow label="API Version" value={health.version} />}
          {lastChecked && <SettingRow label="Last Checked" value={formatDate(lastChecked.toISOString())} />}
          <SettingRow label="Blockchain" value="Local Hardhat (http://127.0.0.1:8545)" />
          <SettingRow label="Contract" value="CertificateRegistry.sol" />
          <SettingRow label="Hashing Algorithm" value="SHA-256 (Node.js crypto)" />
          <SettingRow label="Certificate Storage" value="Off-chain (server filesystem)" />
        </div>
      </Section>

      {/* About */}
      <Section icon={Info} title="About">
        <div className="divide-y divide-border">
          <SettingRow label="Project" value="CNS Project 97" />
          <SettingRow label="Title" value="Blockchain-Based Certificate Verification" />
          <SettingRow label="Blockchain Layer" value="Hardhat · Solidity · ethers.js v6 · OpenZeppelin" />
          <SettingRow label="Backend" value="Node.js · Express · TypeScript · SQLite" />
          <SettingRow label="Frontend" value="React · Vite · TypeScript · Tailwind · shadcn/ui" />
        </div>
      </Section>
    </div>
  );
}

function Section({ icon: Icon, title, children }: {
  icon: React.ElementType; title: string; children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-white">
      <div className="flex items-center gap-2 border-b border-border px-5 py-4">
        <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function SettingRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3">
      <span className="text-[13px] text-muted-foreground shrink-0">{label}</span>
      <span className="text-[13px] font-medium text-foreground text-right">{value}</span>
    </div>
  );
}
