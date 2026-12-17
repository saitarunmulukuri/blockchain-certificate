import { useState, type FormEvent } from "react";
import { useNavigate, Navigate, Link, useLocation } from "react-router-dom";
import { Shield, Eye, EyeOff, Loader2, Lock, ShieldCheck, Link2, ArrowLeft, AlertCircle } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import type { ApiSuccess, AuthData, ApiError } from "@/types";
import { cn } from "@/lib/utils";
import LetterGlitch from "@/components/ui/LetterGlitch";
import { QuickRoleLogin } from "@/components/dev/QuickRoleLogin";

export default function Login() {
  const { isAuthenticated, login, sessionExpired, clearSessionExpired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Check if routed due to expired session
  const isSessionExpired =
    sessionExpired ||
    (location.state as { sessionExpired?: boolean })?.sessionExpired === true;

  // Already authenticated — redirect to dashboard or intended route
  if (isAuthenticated) {
    const fromState = (location.state as { from?: { pathname: string; search?: string } })?.from;
    const dest = fromState?.pathname ? `${fromState.pathname}${fromState.search || ""}` : "/dashboard";
    return <Navigate to={dest} replace />;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isLoading) return; // Prevent duplicate submission
    setError(null);

    if (!username.trim() || !password) {
      setError("Please enter your username and password.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      let body: ApiSuccess<AuthData> | ApiError | null = null;
      try {
        body = (await res.json()) as ApiSuccess<AuthData> | ApiError;
      } catch {
        body = null;
      }

      if (!res.ok || !body || !body.success) {
        const msg =
          body && !body.success && body.error?.message
            ? body.error.message
            : res.status === 401
            ? "Invalid username or password."
            : "Sign in failed. Please verify the backend is running.";
        setError(msg);
        return;
      }

      clearSessionExpired();
      login(body.data.token, body.data.user);

      // Return to intended location if user was redirected from a protected page
      const fromState = (location.state as { from?: { pathname: string; search?: string } })?.from;
      const destination = fromState?.pathname
        ? `${fromState.pathname}${fromState.search || ""}`
        : "/dashboard";
      navigate(destination, { replace: true });
    } catch {
      setError("Cannot reach the server. Make sure the backend is running.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="login-root">
      {/* ── LetterGlitch animated atmosphere (White canvas with dark technical characters) ── */}
      <div className="login-canvas-layer" aria-hidden="true">
        <LetterGlitch
          glitchColors={["#040F25", "#232830"]}
          glitchSpeed={45}
          centerVignette={true}
          outerVignette={false}
          smooth={true}
          lightMode={true}
          backgroundColor="#FFFFFF"
          characters="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
        />
      </div>

      {/* ── Subtle light overlay — ensures optimal readability behind card ── */}
      <div className="login-overlay" aria-hidden="true" />

      {/* ── Top security status bar ── */}
      <div className="login-status-bar" role="banner" aria-label="System status">
        <div className="login-status-bar__inner">
          <div className="login-status-item">
            <span className="login-status-pulse login-status-pulse--green" aria-hidden="true" />
            <span>Blockchain Node Connected</span>
          </div>
          <div className="login-status-item login-status-item--center">
            <Shield className="size-3 text-[#007EA7]" aria-hidden="true" />
            <span>CertVerify Secure Gateway</span>
          </div>
          <div className="login-status-item login-status-item--right">
            <span className="login-status-pulse login-status-pulse--blue" aria-hidden="true" />
            <span>SHA-256 Active</span>
          </div>
        </div>
      </div>

      {/* ── Main login panel ── */}
      <main
        className="login-main"
        id="login-main"
        aria-label="Authentication"
      >
        <div className="login-panel">
          {/* ── Back to public landing page ── */}
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#007EA7] transition-colors mb-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7] rounded px-1 py-0.5 -ml-1 w-fit"
            aria-label="Back to CertVerify landing page"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>Back to CertVerify</span>
          </Link>

          {/* ── Brand header ── */}
          <header className="login-brand">
            <div className="login-brand__icon-wrap" aria-hidden="true">
              <Shield className="size-5 text-[#007EA7]" strokeWidth={2} />
            </div>
            <div className="login-brand__text">
              <h1 className="login-brand__wordmark">
                Cert<span className="login-brand__wordmark-accent">Verify</span>
              </h1>
              <p className="login-brand__tagline">
                Secure blockchain certificate infrastructure
              </p>
            </div>
          </header>

          {/* ── Panel divider ── */}
          <div className="login-panel__divider" aria-hidden="true" />

          {/* ── Auth form area ── */}
          <section aria-labelledby="login-form-heading">
            <div className="login-form-header">
              <Lock className="size-4 text-[#007EA7]" aria-hidden="true" />
              <h2 id="login-form-heading" className="login-form-header__title">
                Sign in to your account
              </h2>
            </div>
            <p className="login-form-sub">
              Use your assigned administrator credentials to continue.
            </p>

            {/* Session expired alert */}
            {isSessionExpired && (
              <div
                role="status"
                className="mb-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/95 p-3 text-xs text-amber-900 shadow-xs animate-in fade-in duration-200"
              >
                <AlertCircle className="size-4 shrink-0 text-amber-600 mt-0.5" aria-hidden="true" />
                <span className="font-medium leading-relaxed">
                  Your session has expired. Please sign in again.
                </span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="login-form">

              {/* Username field */}
              <div className="login-field">
                <label htmlFor="username" className="login-label">
                  Username
                </label>
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  required
                  disabled={isLoading}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className={cn(
                    "login-input",
                    error && "login-input--error"
                  )}
                  aria-describedby={error ? "login-error" : undefined}
                />
              </div>

              {/* Password field */}
              <div className="login-field">
                <label htmlFor="password" className="login-label">
                  Password
                </label>
                <div className="login-input-wrap">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    disabled={isLoading}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className={cn(
                      "login-input login-input--password",
                      error && "login-input--error"
                    )}
                    aria-describedby={error ? "login-error" : undefined}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    disabled={isLoading}
                    className="login-toggle-password"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {/* Error message */}
              {error && (
                <p
                  id="login-error"
                  role="alert"
                  className="login-error"
                >
                  <span className="login-error__dot" aria-hidden="true" />
                  {error}
                </p>
              )}

              {/* Submit */}
              <button
                id="login-submit"
                type="submit"
                disabled={isLoading}
                className="login-submit"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    <span>Signing in…</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="size-4" aria-hidden="true" />
                    <span>Sign in securely</span>
                  </>
                )}
              </button>
            </form>

            {/* ── Development Mode Quick Role Login (DEV ONLY) ── */}
            {import.meta.env.DEV && <QuickRoleLogin disabled={isLoading} />}
          </section>

          {/* ── Panel divider ── */}
          <div className="login-panel__divider" aria-hidden="true" />

          {/* ── Security assurance row ── */}
          <div className="login-assurance" aria-label="Security information">
            <div className="login-assurance__item">
              <Lock className="size-3.5 text-[#007EA7]" aria-hidden="true" />
              <span>TLS encrypted</span>
            </div>
            <span className="login-assurance__sep" aria-hidden="true">·</span>
            <div className="login-assurance__item">
              <Link2 className="size-3.5 text-[#007EA7]" aria-hidden="true" />
              <span>On-chain audit trail</span>
            </div>
            <span className="login-assurance__sep" aria-hidden="true">·</span>
            <div className="login-assurance__item">
              <ShieldCheck className="size-3.5 text-[#007EA7]" aria-hidden="true" />
              <span>SHA-256 verified</span>
            </div>
          </div>
        </div>
      </main>

      {/* ── Bottom attribution bar ── */}
      <footer className="login-footer" role="contentinfo">
        <p className="login-footer__text">
          CNS Project 97 — <span className="login-footer__muted">Blockchain-Based Certificate Verification</span>
        </p>
      </footer>
    </div>
  );
}
