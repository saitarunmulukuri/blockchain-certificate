import { Link, useNavigate } from "react-router-dom";
import {
  Shield,
  CheckCircle2,
  XCircle,
  Settings as SettingsIcon,
  LogOut,
  Mail,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { Button } from "@/components/ui/button";

export default function Profile() {
  const { user, logout, canRegister, canRevokeAny } = useAuth();
  const navigate = useNavigate();

  if (!user) return null;

  const handleSignOut = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const getRoleDescription = () => {
    switch (user.role) {
      case "ADMIN":
        return "Full system administrator with authority to manage issuers, inspect the global certificate registry, and perform administrative revocations.";
      case "ISSUER":
        return "Authorized certificate authority credentialed to issue, register, and revoke cryptographic certificate records on the blockchain.";
      case "VERIFIER":
        return "Verification auditor authorized to inspect and cryptographically verify certificate authenticity and maintain audit history.";
      default:
        return "Platform user account.";
    }
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 animate-in fade-in duration-200">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#E2E8F0] pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#040F25]">
            User Profile
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Account identity, credentials, and platform role permissions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-8 text-xs border-[#E2E8F0] text-slate-700 hover:bg-slate-50"
          >
            <Link to="/settings">
              <SettingsIcon className="size-3.5 mr-1.5" aria-hidden="true" />
              Settings
            </Link>
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleSignOut}
            className="h-8 text-xs text-red-600 hover:bg-red-50 hover:text-red-700"
          >
            <LogOut className="size-3.5 mr-1.5" aria-hidden="true" />
            Sign out
          </Button>
        </div>
      </div>

      {/* ── User Overview Card ── */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-[#007EA7]/10 border border-[#007EA7]/20 font-bold text-[#007EA7] text-xl">
              {user.username.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-lg font-bold text-[#040F25]">{user.username}</h2>
                <RoleBadge role={user.role} />
              </div>
              <p className="mt-1 text-xs text-slate-500 flex items-center gap-1.5">
                <Mail className="size-3 text-slate-400" aria-hidden="true" />
                <span>{user.email || "No email address linked"}</span>
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 border border-[#E2E8F0] px-4 py-2.5 sm:text-right">
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold block">
              User ID
            </span>
            <span className="font-mono text-sm font-bold text-[#040F25]">
              #{user.id}
            </span>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-[#E2E8F0]">
          <p className="text-xs text-slate-600 leading-relaxed">
            {getRoleDescription()}
          </p>
        </div>
      </div>

      {/* ── Role Capabilities & Permissions ── */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-xs overflow-hidden">
        <div className="border-b border-[#E2E8F0] bg-slate-50/60 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Shield className="size-4 text-[#007EA7]" aria-hidden="true" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#040F25]">
              Permissions &amp; Authorizations
            </h3>
          </div>
        </div>

        <div className="divide-y divide-[#E2E8F0] text-xs">
          <div className="flex items-center justify-between p-4">
            <div>
              <span className="font-semibold text-[#040F25] block">
                Certificate Issuance &amp; Registration
              </span>
              <span className="text-slate-500 text-[11px]">
                Compute SHA-256 digests and record immutable credentials on the smart contract.
              </span>
            </div>
            <div className="shrink-0 ml-4">
              {canRegister ? (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  <CheckCircle2 className="size-3 text-emerald-600" aria-hidden="true" />
                  Authorized
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                  <XCircle className="size-3 text-slate-400" aria-hidden="true" />
                  Restricted
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between p-4">
            <div>
              <span className="font-semibold text-[#040F25] block">
                On-Chain Certificate Revocation
              </span>
              <span className="text-slate-500 text-[11px]">
                Permanently mark certificates as revoked on the Ethereum ledger.
              </span>
            </div>
            <div className="shrink-0 ml-4">
              {canRevokeAny ? (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  <CheckCircle2 className="size-3 text-emerald-600" aria-hidden="true" />
                  Full (Any Certificate)
                </span>
              ) : user.role === "ISSUER" ? (
                <span className="inline-flex items-center gap-1 font-semibold text-[#007EA7] bg-[#007EA7]/10 px-2 py-0.5 rounded border border-[#007EA7]/20">
                  <CheckCircle2 className="size-3 text-[#007EA7]" aria-hidden="true" />
                  Own Certificates
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                  <XCircle className="size-3 text-slate-400" aria-hidden="true" />
                  Restricted
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between p-4">
            <div>
              <span className="font-semibold text-[#040F25] block">
                Public &amp; Auditor Verification
              </span>
              <span className="text-slate-500 text-[11px]">
                Cryptographically verify document hashes against smart contract storage.
              </span>
            </div>
            <div className="shrink-0 ml-4">
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                <CheckCircle2 className="size-3 text-emerald-600" aria-hidden="true" />
                Authorized
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between p-4">
            <div>
              <span className="font-semibold text-[#040F25] block">
                Issuer Management (Admin Control)
              </span>
              <span className="text-slate-500 text-[11px]">
                Create, activate, and deactivate certificate issuing authorities.
              </span>
            </div>
            <div className="shrink-0 ml-4">
              {user.role === "ADMIN" ? (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  <CheckCircle2 className="size-3 text-emerald-600" aria-hidden="true" />
                  Full Admin
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                  <XCircle className="size-3 text-slate-400" aria-hidden="true" />
                  Restricted
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
