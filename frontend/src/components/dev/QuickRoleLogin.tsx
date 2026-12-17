/**
 * QuickRoleLogin.tsx
 *
 * DEVELOPMENT ONLY control for rapid role-based testing.
 *
 * Safety Invariants:
 *  - Stripped out of production builds via Vite dead-code elimination.
 *  - Runtime guard returns null if !import.meta.env.DEV.
 *  - Authenticates real test accounts via standard POST /api/auth/login.
 *  - Does NOT manipulate localStorage directly or bypass JWT/RBAC.
 */

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Shield, FileCheck2, Eye, Loader2, Sparkles } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import type { ApiSuccess, AuthData, ApiError, UserRole } from "@/types";

interface DevRoleAccount {
  role: UserRole;
  label: string;
  username: string;
  password: string;
  badge: string;
  icon: typeof Shield;
}

const DEV_ACCOUNTS: DevRoleAccount[] = [
  {
    role: "ADMIN",
    label: "Admin",
    username: "admin",
    password: "Admin@12345678",
    badge: "Full Access",
    icon: Shield,
  },
  {
    role: "ISSUER",
    label: "Issuer",
    username: "dev-issuer",
    password: "DevIssuer@2024!",
    badge: "Register / Revoke",
    icon: FileCheck2,
  },
  {
    role: "VERIFIER",
    label: "Verifier",
    username: "dev-verifier",
    password: "DevVerifier@2024!",
    badge: "Read Only",
    icon: Eye,
  },
];

interface QuickRoleLoginProps {
  disabled?: boolean;
}

export function QuickRoleLogin({ disabled = false }: QuickRoleLoginProps) {
  // Hard runtime gate
  if (!import.meta.env.DEV) {
    return null;
  }

  const { login } = useAuth();
  const navigate = useNavigate();
  const [authenticatingRole, setAuthenticatingRole] = useState<UserRole | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleQuickLogin(account: DevRoleAccount) {
    setErrorMessage(null);
    setAuthenticatingRole(account.role);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: account.username,
          password: account.password,
        }),
      });

      const body = (await res.json()) as ApiSuccess<AuthData> | ApiError;

      if (!res.ok || !body.success) {
        const msg = !body.success
          ? body.error.message
          : "Authentication failed.";
        setErrorMessage(`[${account.label}] ${msg}`);
        return;
      }

      // Validated JWT session through standard AuthContext
      login(body.data.token, body.data.user);
      navigate("/dashboard", { replace: true });
    } catch {
      setErrorMessage("Cannot connect to server. Verify backend is running on :3001.");
    } finally {
      setAuthenticatingRole(null);
    }
  }

  const isBusy = disabled || authenticatingRole !== null;

  return (
    <div
      className="mt-5 rounded-lg border border-dashed border-amber-300/80 bg-amber-50/50 p-3.5 text-xs transition-colors dark:border-amber-500/30 dark:bg-amber-950/20"
      aria-label="Development role switcher"
      id="dev-quick-role-panel"
    >
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-1.5">
          <Sparkles className="size-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <span className="font-mono text-[10px] font-bold tracking-wider text-amber-700 uppercase dark:text-amber-400">
            DEVELOPMENT MODE
          </span>
        </div>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Quick sign in as:
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {DEV_ACCOUNTS.map((account) => {
          const Icon = account.icon;
          const isCurrentLoading = authenticatingRole === account.role;

          return (
            <button
              key={account.role}
              id={`quick-login-${account.role.toLowerCase()}`}
              type="button"
              disabled={isBusy}
              onClick={() => handleQuickLogin(account)}
              className="group relative flex flex-col items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-2 text-center shadow-2xs transition-all hover:border-[#007EA7] hover:bg-slate-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-[#007EA7] dark:hover:bg-slate-800/80"
            >
              {isCurrentLoading ? (
                <Loader2 className="size-4 animate-spin text-[#007EA7]" aria-hidden="true" />
              ) : (
                <Icon
                  className="size-4 text-slate-600 transition-colors group-hover:text-[#007EA7] dark:text-slate-400"
                  aria-hidden="true"
                />
              )}
              <span className="font-semibold text-slate-800 dark:text-slate-200 text-[11px]">
                {account.label}
              </span>
              <span className="text-[9px] text-slate-400 font-mono leading-none">
                {account.username}
              </span>
            </button>
          );
        })}
      </div>

      {errorMessage && (
        <p
          role="alert"
          className="mt-2 text-[11px] text-red-600 dark:text-red-400 font-medium"
        >
          {errorMessage}
        </p>
      )}
    </div>
  );
}
