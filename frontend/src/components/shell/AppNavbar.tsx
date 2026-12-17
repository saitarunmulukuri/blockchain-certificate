import { useMemo, useState } from "react";
import { useLocation, useNavigate, Link } from "react-router-dom";
import {
  Menu,
  Bell,
  HelpCircle,
  LogOut,
  User as UserIcon,
  Settings,
  Shield,
  ChevronRight,
  FileCheck,
  AlertOctagon,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Search,
} from "lucide-react";
import { cn, formatRelativeTime } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { useHealth } from "@/contexts/HealthContext";
import { useActivity } from "@/hooks/useActivity";
import { RoleBadge } from "@/components/ui/RoleBadge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { ActivityItem } from "@/types";

interface AppNavbarProps {
  onOpenMobile: () => void;
}

interface BreadcrumbItem {
  label: string;
  to?: string;
}

interface PageBreadcrumb {
  title: string;
  parent: BreadcrumbItem;
}

/** Route path to human-readable title and navigable parent */
function getBreadcrumbMeta(pathname: string): PageBreadcrumb {
  switch (pathname) {
    case "/dashboard":
      return { title: "Dashboard", parent: { label: "Workspace" } };
    case "/admin/issuers":
      return { title: "Issuer Management", parent: { label: "Admin" } };
    case "/admin/certificates":
      return { title: "Certificate Management", parent: { label: "Admin" } };
    case "/verify":
      return { title: "Verify Certificate", parent: { label: "Verification" } };
    case "/issuer/register":
      return { title: "Register Certificate", parent: { label: "Certificates", to: "/certificates" } };
    case "/issuer/certificates":
      return { title: "My Certificates", parent: { label: "Certificates" } };
    case "/issuer/revocations":
      return { title: "Certificate Revocations", parent: { label: "Certificates", to: "/certificates" } };
    case "/verifier/history":
      return { title: "Verification History", parent: { label: "Verification", to: "/verify" } };
    case "/profile":
      return { title: "User Profile", parent: { label: "Account" } };
    case "/settings":
      return { title: "Application Settings", parent: { label: "System" } };
    default:
      if (pathname.startsWith("/certificates/")) {
        return {
          title: "Certificate Detail",
          parent: { label: "Certificates", to: "/certificates" },
        };
      }
      return { title: "Overview", parent: { label: "CertVerify" } };
  }
}

const STORAGE_LAST_READ_KEY = "certverify_last_read_activity";

export function AppNavbar({ onOpenMobile }: AppNavbarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { status } = useHealth();
  const { activity, isLoading: isActivityLoading } = useActivity(10);

  // ── Unread Activity Tracking via LocalStorage ───────────
  const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LAST_READ_KEY);
      return saved ? parseInt(saved, 10) : 0;
    } catch {
      return 0;
    }
  });

  const unreadCount = useMemo(() => {
    if (!activity || activity.length === 0) return 0;
    if (lastReadTimestamp === 0) return activity.length;
    return activity.filter((item) => {
      const itemTime = new Date(item.timestamp).getTime();
      return itemTime > lastReadTimestamp;
    }).length;
  }, [activity, lastReadTimestamp]);

  const handleMarkAllRead = () => {
    const now = Date.now();
    setLastReadTimestamp(now);
    try {
      localStorage.setItem(STORAGE_LAST_READ_KEY, now.toString());
    } catch {
      // Ignore storage errors
    }
  };

  const handleNotificationClick = (item: ActivityItem) => {
    // Update last read timestamp on interaction
    const itemTime = new Date(item.timestamp).getTime();
    if (itemTime > lastReadTimestamp) {
      const updated = Math.max(lastReadTimestamp, itemTime);
      setLastReadTimestamp(updated);
      try {
        localStorage.setItem(STORAGE_LAST_READ_KEY, updated.toString());
      } catch {
        // Ignore
      }
    }

    if (item.certificateId) {
      if (user?.role === "VERIFIER") {
        navigate("/verify");
      } else {
        navigate(`/certificates/${item.certificateId}`);
      }
    }
  };

  // ── Breadcrumbs & Dynamic Meta ──────────────────────────
  const breadcrumb = useMemo(() => {
    return getBreadcrumbMeta(location.pathname);
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <TooltipProvider delayDuration={200}>
      <header
        className="sticky top-0 z-30 flex h-[72px] shrink-0 items-center justify-between border-b border-[#E2E8F0] bg-white px-4 md:px-6 shadow-[0_1px_2px_0_rgba(0,0,0,0.03)]"
        role="banner"
      >
        {/* ── Left: Brand & Real Breadcrumb Navigation ── */}
        <div className="flex items-center gap-3 min-w-0">
          {/* Mobile drawer toggle */}
          <button
            type="button"
            onClick={onOpenMobile}
            className={cn(
              "flex size-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors lg:hidden shrink-0",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
            )}
            aria-label="Open mobile menu"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>

          {/* Logo / Brand mark */}
          <Link
            to="/dashboard"
            className="flex items-center gap-2.5 rounded-lg py-1 px-1.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
            aria-label="CertVerify Dashboard"
          >
            <div className="flex size-8 items-center justify-center rounded-lg bg-[#007EA7] shadow-sm">
              <Shield className="size-4 text-white" aria-hidden="true" />
            </div>
            <span className="font-bold text-base tracking-tight text-[#040F25] hidden sm:inline-block">
              Cert<span className="text-[#007EA7]">Verify</span>
            </span>
          </Link>

          {/* Vertical divider */}
          <div className="hidden md:block h-6 w-px bg-[#E2E8F0] mx-1 shrink-0" aria-hidden="true" />

          {/* Center/Left-center: Page Title & Breadcrumb */}
          <div className="flex flex-col justify-center min-w-0">
            <nav className="flex items-center gap-1.5 text-xs font-medium" aria-label="Breadcrumb">
              {breadcrumb.parent.to ? (
                <Link
                  to={breadcrumb.parent.to}
                  className="text-slate-400 hover:text-[#007EA7] transition-colors focus-visible:outline-none focus-visible:underline shrink-0"
                >
                  {breadcrumb.parent.label}
                </Link>
              ) : (
                <span className="text-slate-400 select-none shrink-0">{breadcrumb.parent.label}</span>
              )}
              <ChevronRight className="size-3 text-slate-300 shrink-0" aria-hidden="true" />
              <span className="text-slate-700 font-semibold truncate" aria-current="page">
                {breadcrumb.title}
              </span>
            </nav>
            <p className="text-sm sm:text-base font-bold text-[#040F25] tracking-tight leading-none mt-0.5 truncate">
              {breadcrumb.title}
            </p>
          </div>
        </div>

        {/* ── Right: Health Dot, Notifications, Help, User Menu ── */}
        <div className="flex items-center gap-1.5 sm:gap-2 md:gap-3 shrink-0">
          {/* Backend API Health Status */}
          <div
            className="flex items-center gap-2 px-2 py-1 text-xs text-slate-500 font-medium"
            title={`CertVerify Backend API: ${
              status === "online"
                ? "Online (Healthy)"
                : status === "offline"
                ? "Offline (Unreachable)"
                : "Checking status…"
            }`}
            aria-label={`CertVerify Backend API status: ${status}`}
            role="status"
          >
            <span
              className={cn(
                "size-2 rounded-full shrink-0 transition-colors",
                status === "online" && "bg-emerald-500",
                status === "offline" && "bg-rose-500",
                (status === "checking" || status === "unknown") && "bg-amber-400 animate-pulse"
              )}
              aria-hidden="true"
            />
            <span className="hidden sm:inline text-xs text-slate-600 font-medium capitalize">
              {status === "online" ? "Online" : status === "offline" ? "Offline" : "Checking"}
            </span>
          </div>

          {/* Notifications Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className={cn(
                  "relative flex size-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
                )}
                aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
              >
                <Bell className="size-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-[#007EA7]">
                    <span className="sr-only">{unreadCount} unread notifications</span>
                  </span>
                )}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-[calc(100vw-2rem)] sm:w-80 md:w-96 max-w-sm bg-white border border-[#E2E8F0] shadow-xl rounded-xl p-0 overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3 bg-slate-50/50">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Activity & Alerts
                  </p>
                  {unreadCount > 0 && (
                    <span className="rounded-full bg-[#007EA7]/10 px-1.5 py-0.2 text-[10px] font-bold text-[#007EA7]">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                {unreadCount > 0 ? (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-[11px] font-semibold text-[#007EA7] hover:underline focus-visible:outline-none"
                  >
                    Mark all read
                  </button>
                ) : (
                  <span className="text-[10px] text-slate-400 font-medium">All caught up</span>
                )}
              </div>

              {/* Offline Warning Banner if Backend Unreachable */}
              {status === "offline" && (
                <div className="flex items-start gap-2.5 p-3 bg-amber-50/80 border-b border-amber-200/50 text-xs text-amber-900">
                  <AlertTriangle className="size-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-semibold text-amber-900">Backend API Offline</p>
                    <p className="text-[11px] text-amber-700 mt-0.5">
                      Live activity updates are paused until connection is restored.
                    </p>
                  </div>
                </div>
              )}

              {/* Activity List */}
              <div className="max-h-72 overflow-y-auto divide-y divide-[#E2E8F0]">
                {isActivityLoading && activity.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    <div className="size-5 animate-spin rounded-full border-2 border-[#E2E8F0] border-t-[#007EA7] mx-auto mb-2" />
                    Loading activity…
                  </div>
                ) : activity.length === 0 ? (
                  <div className="py-8 text-center px-4">
                    <Bell className="size-6 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs font-semibold text-slate-700">No activity yet</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Certificates registered, revoked, or verified will appear here in real time.
                    </p>
                  </div>
                ) : (
                  activity.map((item) => {
                    const itemTime = new Date(item.timestamp).getTime();
                    const isUnread = itemTime > lastReadTimestamp;

                    return (
                      <div
                        key={item.id}
                        onClick={() => handleNotificationClick(item)}
                        className={cn(
                          "flex items-start gap-3 p-3 transition-colors cursor-pointer text-left hover:bg-slate-50",
                          isUnread && "bg-sky-50/30"
                        )}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            handleNotificationClick(item);
                          }
                        }}
                      >
                        {/* Event Type Icon */}
                        <div className="mt-0.5 shrink-0">
                          {item.type === "REGISTRATION" && (
                            <div className="flex size-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100">
                              <FileCheck className="size-3.5" aria-hidden="true" />
                            </div>
                          )}
                          {item.type === "REVOCATION" && (
                            <div className="flex size-7 items-center justify-center rounded-lg bg-rose-50 text-rose-600 border border-rose-100">
                              <AlertOctagon className="size-3.5" aria-hidden="true" />
                            </div>
                          )}
                          {item.type === "VERIFICATION" && (
                            <div className="flex size-7 items-center justify-center rounded-lg bg-sky-50 text-[#007EA7] border border-sky-100">
                              <Search className="size-3.5" aria-hidden="true" />
                            </div>
                          )}
                        </div>

                        {/* Event Details */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-xs font-semibold text-[#040F25]">
                              {item.type === "REGISTRATION" && "Certificate Registered"}
                              {item.type === "REVOCATION" && "Certificate Revoked"}
                              {item.type === "VERIFICATION" && (
                                <>
                                  Verification:{" "}
                                  <span
                                    className={cn(
                                      item.outcome === "VALID"
                                        ? "text-emerald-600"
                                        : item.outcome === "REVOKED"
                                        ? "text-amber-600"
                                        : "text-rose-600"
                                    )}
                                  >
                                    {item.outcome ?? "CHECKED"}
                                  </span>
                                </>
                              )}
                            </p>
                            {isUnread && (
                              <span className="size-1.5 rounded-full bg-[#007EA7] shrink-0" aria-label="Unread" />
                            )}
                          </div>
                          <p className="text-[11px] font-mono text-slate-600 truncate mt-0.5">
                            {item.certificateId}
                          </p>
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mt-1">
                            {item.user?.username && <span>by {item.user.username}</span>}
                            {item.user?.username && <span>•</span>}
                            <span>{formatRelativeTime(item.timestamp)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Help Menu & Quick Guidance */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className={cn(
                  "flex size-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
                )}
                aria-label="Help and guidance"
              >
                <HelpCircle className="size-4" aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-[calc(100vw-2rem)] sm:w-80 md:w-96 max-h-[85vh] overflow-y-auto bg-white border border-[#E2E8F0] shadow-xl rounded-xl p-0"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3 bg-slate-50/50">
                <div>
                  <p className="text-xs font-bold text-[#040F25]">CertVerify Guidance</p>
                  <p className="text-[11px] text-slate-500">Cryptographic Credential Verification</p>
                </div>
                {user?.role && <RoleBadge role={user.role} />}
              </div>

              {/* Role-Specific Capabilities */}
              <div className="p-3 border-b border-[#E2E8F0] text-xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  {user?.role === "ADMIN" && "Administrator Operations"}
                  {user?.role === "ISSUER" && "Issuer Operations"}
                  {(user?.role === "VERIFIER" || !user?.role) && "Verifier Operations"}
                </p>

                {user?.role === "ADMIN" && (
                  <div className="space-y-2 text-slate-600">
                    <div className="flex items-start gap-2">
                      <ShieldCheck className="size-4 text-[#007EA7] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-slate-800">Issuer Management:</span> Approve or
                        revoke accredited institutional issuers.
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <FileCheck className="size-4 text-[#007EA7] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-slate-800">Certificate Registry:</span> Monitor
                        all registered certificates and audit on-chain anchors.
                      </div>
                    </div>
                  </div>
                )}

                {user?.role === "ISSUER" && (
                  <div className="space-y-2 text-slate-600">
                    <div className="flex items-start gap-2">
                      <FileCheck className="size-4 text-[#007EA7] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-slate-800">Register Certificate:</span> Hash
                        document and anchor SHA-256 fingerprint on-chain.
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <AlertOctagon className="size-4 text-[#007EA7] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-slate-800">Revocation:</span> Invalidate issued
                        credentials with permanent cryptographic proof.
                      </div>
                    </div>
                  </div>
                )}

                {(user?.role === "VERIFIER" || !user?.role) && (
                  <div className="space-y-2 text-slate-600">
                    <div className="flex items-start gap-2">
                      <CheckCircle2 className="size-4 text-[#007EA7] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-slate-800">Verify Certificate:</span> Check
                        document hash or certificate ID against the blockchain.
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <Search className="size-4 text-[#007EA7] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-slate-800">Audit History:</span> Review team
                        verification logs and audit records.
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Verification Status Key */}
              <div className="p-3 border-b border-[#E2E8F0] text-xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Verification Outcomes
                </p>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-emerald-600 flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-emerald-500" />
                      VALID
                    </span>
                    <span className="text-slate-500">Hash matches blockchain; active</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-rose-600 flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-rose-500" />
                      TAMPERED
                    </span>
                    <span className="text-slate-500">File modified post-issuance</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-amber-600 flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-amber-500" />
                      REVOKED
                    </span>
                    <span className="text-slate-500">Invalidated by the issuer</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-500 flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-slate-400" />
                      NOT FOUND
                    </span>
                    <span className="text-slate-500">No record exists in registry</span>
                  </div>
                </div>
              </div>

              {/* Quick Navigation Action */}
              <div className="p-2 bg-slate-50/50">
                <DropdownMenuItem
                  onSelect={() => navigate("/verify")}
                  className="flex items-center justify-between text-xs py-2 px-3 cursor-pointer rounded-lg hover:bg-white border border-transparent hover:border-[#E2E8F0] font-semibold text-[#007EA7]"
                >
                  <span>Open Verification Portal</span>
                  <ArrowRight className="size-3.5" />
                </DropdownMenuItem>
              </div>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Vertical Separator */}
          <div className="h-6 w-px bg-[#E2E8F0]" aria-hidden="true" />

          {/* User Profile Menu */}
          {user && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl border border-transparent p-1.5 transition-all hover:bg-slate-100/80 hover:border-[#E2E8F0]",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
                  )}
                  aria-label="Open user profile menu"
                >
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#007EA7]/10 border border-[#007EA7]/20 font-bold text-xs text-[#007EA7]">
                    {user.username.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="hidden text-left md:block">
                    <p className="text-xs font-semibold leading-tight text-[#040F25]">
                      {user.username}
                    </p>
                    <div className="mt-0.5">
                      <RoleBadge role={user.role} />
                    </div>
                  </div>
                </button>
              </DropdownMenuTrigger>

              <DropdownMenuContent
                align="end"
                className="w-56 bg-white border border-[#E2E8F0] shadow-xl rounded-xl p-1"
              >
                <DropdownMenuLabel className="font-normal px-3 py-2">
                  <div className="flex flex-col gap-0.5">
                    <p className="text-xs font-bold text-[#040F25]">{user.username}</p>
                    <p className="text-[11px] text-slate-500 truncate">{user.email || "No email assigned"}</p>
                    <div className="mt-1.5">
                      <RoleBadge role={user.role} />
                    </div>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="bg-[#E2E8F0]" />
                <DropdownMenuItem
                  onSelect={() => navigate("/profile")}
                  className="flex items-center gap-2.5 text-xs py-2 px-3 cursor-pointer rounded-lg hover:bg-slate-50"
                >
                  <UserIcon className="size-4 text-slate-500" />
                  <span>Profile Overview</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => navigate("/settings")}
                  className="flex items-center gap-2.5 text-xs py-2 px-3 cursor-pointer rounded-lg hover:bg-slate-50"
                >
                  <Settings className="size-4 text-slate-500" />
                  <span>Settings & Preferences</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator className="bg-[#E2E8F0]" />
                <DropdownMenuItem
                  onSelect={handleLogout}
                  className="flex items-center gap-2.5 text-xs py-2 px-3 text-rose-600 focus:text-rose-700 cursor-pointer rounded-lg hover:bg-rose-50"
                >
                  <LogOut className="size-4 text-rose-600" />
                  <span className="font-semibold">Sign out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>
    </TooltipProvider>
  );
}
