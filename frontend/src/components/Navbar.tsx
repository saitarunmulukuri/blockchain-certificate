/**
 * Navbar — Top application bar.
 *
 * NOTE ON REACT BITS PRO NAVBAR 6:
 * This component is a clean foundation that will be replaced / enhanced
 * with the React Bits Pro Navbar 6 component once the REACTBITS_LICENSE_KEY
 * is confirmed in frontend/.env.local.
 *
 * The structure here intentionally mirrors the Navbar 6 API surface
 * (expanding search, notifications popover, account dropdown) so that
 * the swap requires minimal structural changes.
 */
import { useState, useRef, useEffect } from "react";
import { Search, Bell, Menu, LogOut, User, ChevronDown } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { useHealth } from "@/contexts/HealthContext";
import { Badge, roleBadgeVariant } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";

// ── Route title map ───────────────────────────────────────
const ROUTE_TITLES: Record<string, string> = {
  "/dashboard":    "Dashboard",
  "/verify":       "Verify Certificate",
  "/issue":        "Register Certificate",
  "/certificates": "Certificate Registry",
  "/settings":     "Settings",
  "/activity":     "Activity",
  "/history":      "Verification History",
  "/users":        "Users & Issuers",
  "/system":       "System Overview",
};

function NavTitle() {
  const location = useLocation();
  const path = location.pathname;
  // Certificate detail
  if (path.startsWith("/certificates/") && path.length > 14) {
    return (
      <div className="flex-1 min-w-0">
        <p className="truncate text-sm font-semibold text-foreground">Certificate Detail</p>
      </div>
    );
  }
  const title = ROUTE_TITLES[path];
  if (!title) return <div className="flex-1" />;
  return (
    <div className="flex-1 min-w-0">
      <p className="truncate text-sm font-semibold text-foreground">{title}</p>
    </div>
  );
}

// ── System status dot ─────────────────────────────────────

function StatusDot() {
  const { status } = useHealth();

  const label =
    status === "online"
      ? "System online"
      : status === "offline"
      ? "System offline"
      : "Checking system…";

  const colorClass =
    status === "online"
      ? "bg-emerald-500"
      : status === "offline"
      ? "bg-red-500"
      : "bg-amber-400";

  return (
    <div
      className="flex items-center gap-1.5 rounded-full border border-border bg-white px-2.5 py-1"
      title={label}
      aria-label={label}
    >
      <span className={cn("relative flex size-2", colorClass)}>
        {status === "online" && (
          <span
            className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60"
            aria-hidden="true"
          />
        )}
        <span className={cn("relative inline-flex size-2 rounded-full", colorClass)} />
      </span>
      <span className="hidden text-[11px] font-medium text-muted-foreground sm:inline">
        {status === "online" ? "Live" : status === "offline" ? "Offline" : "…"}
      </span>
    </div>
  );
}

// ── Search (expanding) ────────────────────────────────────

function ExpandingSearch() {
  const [expanded, setExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (expanded) inputRef.current?.focus();
  }, [expanded]);

  return (
    <div className={cn("relative flex items-center transition-all duration-200", expanded ? "w-56" : "w-9")}>
      {expanded ? (
        <input
          ref={inputRef}
          type="search"
          placeholder="Search certificates…"
          className={cn(
            "h-9 w-full rounded-md border border-input bg-white px-3 pr-9 text-sm shadow-sm",
            "placeholder:text-muted-foreground",
            "focus:outline-none focus:ring-1 focus:ring-ring"
          )}
          onBlur={() => setExpanded(false)}
          aria-label="Search certificates"
        />
      ) : null}
      <button
        onClick={() => setExpanded((e) => !e)}
        className={cn(
          "flex size-9 items-center justify-center rounded-md text-muted-foreground",
          "hover:bg-muted hover:text-foreground transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          expanded && "absolute right-0"
        )}
        aria-label={expanded ? "Close search" : "Open search"}
        aria-expanded={expanded}
      >
        <Search className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

// ── Notifications (placeholder) ───────────────────────────

function NotificationsButton() {
  return (
    <button
      className={cn(
        "relative flex size-9 items-center justify-center rounded-md text-muted-foreground",
        "hover:bg-muted hover:text-foreground transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      )}
      aria-label="Notifications"
    >
      <Bell className="size-4" aria-hidden="true" />
      {/* Unread indicator — will connect to activity feed in a later stage */}
    </button>
  );
}

// ── Account dropdown ──────────────────────────────────────

function AccountMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  if (!user) return null;

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className={cn(
            "flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm",
            "hover:bg-muted transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          )}
          aria-label="Account menu"
        >
          {/* Avatar */}
          <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-[#007EA7]/10">
            <span className="text-[11px] font-semibold uppercase text-[#007EA7]">
              {user.username.slice(0, 2)}
            </span>
          </div>
          {/* Username + role — hidden on small screens */}
          <div className="hidden flex-col items-start sm:flex">
            <span className="text-[13px] font-medium leading-none text-foreground">
              {user.username}
            </span>
            <Badge
              variant={roleBadgeVariant(user.role)}
              className="mt-0.5 text-[10px] px-1.5 py-0"
            >
              {user.role}
            </Badge>
          </div>
          <ChevronDown className="hidden size-3.5 text-muted-foreground sm:block" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col gap-1">
            <p className="text-sm font-medium">{user.username}</p>
            <p className="text-xs text-muted-foreground">{user.email}</p>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate("/settings")}>
          <User className="size-4" />
          Profile &amp; Settings
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={handleLogout} destructive>
          <LogOut className="size-4" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ── Main Navbar ───────────────────────────────────────────

interface NavbarProps {
  onMenuClick: () => void;
}

export function Navbar({ onMenuClick }: NavbarProps) {
  return (
    <header
      className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-white px-4"
      role="banner"
    >
      {/* Mobile hamburger */}
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={onMenuClick}
        aria-label="Open navigation menu"
      >
        <Menu className="size-5" aria-hidden="true" />
      </Button>

      {/* Page title — derived from current pathname */}
      <NavTitle />

      {/* Right cluster */}
      <div className="flex items-center gap-1.5">
        <StatusDot />
        <ExpandingSearch />
        <NotificationsButton />
        <div className="ml-1 h-5 w-px bg-border" aria-hidden="true" />
        <AccountMenu />
      </div>
    </header>
  );
}
