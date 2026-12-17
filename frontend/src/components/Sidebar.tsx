import { useState, useCallback } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  ShieldCheck,
  FilePlus,
  FolderOpen,
  FileSearch,
  History,
  Users,
  Activity,
  Server,
  Settings,
  ChevronLeft,
  ChevronRight,
  Shield,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { Badge, roleBadgeVariant } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TooltipProvider,
} from "@/components/ui/tooltip";

// ── Nav item definition ──────────────────────────────────

interface NavItem {
  label: string;
  icon: React.ElementType;
  to: string;
}

// ── Role-specific navigation maps ────────────────────────

const ADMIN_NAV: NavItem[] = [
  { label: "Dashboard",       icon: LayoutDashboard, to: "/dashboard" },
  { label: "Certificates",    icon: FolderOpen,      to: "/certificates" },
  { label: "Verification",    icon: ShieldCheck,     to: "/verify" },
  { label: "Users",           icon: Users,           to: "/users" },
  { label: "Activity",        icon: Activity,        to: "/activity" },
  { label: "System Overview", icon: Server,          to: "/system" },
  { label: "Settings",        icon: Settings,        to: "/settings" },
];

const ISSUER_NAV: NavItem[] = [
  { label: "Dashboard",            icon: LayoutDashboard, to: "/dashboard" },
  { label: "Register Certificate", icon: FilePlus,        to: "/issue" },
  { label: "My Certificates",      icon: FolderOpen,      to: "/certificates" },
  { label: "Verification",         icon: ShieldCheck,     to: "/verify" },
  { label: "Activity",             icon: Activity,        to: "/activity" },
  { label: "Settings",             icon: Settings,        to: "/settings" },
];

const VERIFIER_NAV: NavItem[] = [
  { label: "Dashboard",            icon: LayoutDashboard, to: "/dashboard" },
  { label: "Check Certificate",    icon: FileSearch,      to: "/verify" },
  { label: "Verification History", icon: History,         to: "/history" },
  { label: "Settings",             icon: Settings,        to: "/settings" },
];

function getNavItems(role: string): NavItem[] {
  switch (role) {
    case "ADMIN":    return ADMIN_NAV;
    case "ISSUER":   return ISSUER_NAV;
    case "VERIFIER": return VERIFIER_NAV;
    default:         return [];
  }
}

// ── NavItem component ─────────────────────────────────────

function SidebarNavItem({
  item,
  collapsed,
}: {
  item: NavItem;
  collapsed: boolean;
}) {
  const location = useLocation();
  const Icon = item.icon;
  const isActive =
    item.to === "/dashboard"
      ? location.pathname === "/" || location.pathname === "/dashboard"
      : location.pathname === item.to || location.pathname.startsWith(item.to + "/");

  const linkContent = (
    <NavLink
      to={item.to}
      className={cn(
        "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#007EA7]/70",
        isActive
          ? "bg-[#007EA7]/20 text-white"
          : "text-slate-400 hover:bg-white/5 hover:text-slate-200",
        collapsed && "justify-center px-2"
      )}
      aria-current={isActive ? "page" : undefined}
    >
      <Icon
        className={cn(
          "shrink-0",
          collapsed ? "size-5" : "size-4",
          isActive ? "text-[#007EA7]" : "text-slate-500"
        )}
        aria-hidden="true"
      />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </NavLink>
  );

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{linkContent}</TooltipTrigger>
        <TooltipContent side="right" className="font-medium">
          {item.label}
        </TooltipContent>
      </Tooltip>
    );
  }

  return linkContent;
}

// ── Main Sidebar ──────────────────────────────────────────

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

export function Sidebar({ collapsed, onToggle }: SidebarProps) {
  const { user } = useAuth();
  const navItems = user ? getNavItems(user.role) : [];

  return (
    <TooltipProvider delayDuration={150}>
      <aside
        className={cn(
          "flex h-full flex-col",
          "bg-[#040F25] border-r border-[#323840]",
          "sidebar-transition",
          collapsed ? "w-16" : "w-[248px]"
        )}
        aria-label="Main navigation"
      >
        {/* ── Brand ── */}
        <div
          className={cn(
            "flex h-16 shrink-0 items-center border-b border-[#323840] px-4",
            collapsed ? "justify-center" : "gap-3"
          )}
        >
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#007EA7]">
            <Shield className="size-4 text-white" aria-hidden="true" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                CertVerify
              </p>
              <p className="truncate text-[11px] text-slate-500">
                Blockchain System
              </p>
            </div>
          )}
        </div>

        {/* ── Navigation ── */}
        <nav
          className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-3"
          aria-label="Application menu"
        >
          {navItems.map((item) => (
            <SidebarNavItem key={item.to} item={item} collapsed={collapsed} />
          ))}
        </nav>

        {/* ── User pill ── */}
        {user && (
          <div
            className={cn(
              "shrink-0 border-t border-[#323840] p-3",
              collapsed ? "flex justify-center" : ""
            )}
          >
            {collapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <div
                    className="flex size-9 cursor-default items-center justify-center rounded-lg bg-[#007EA7]/20"
                    aria-label={`${user.username} (${user.role})`}
                  >
                    <span className="text-xs font-semibold uppercase text-[#007EA7]">
                      {user.username.slice(0, 2)}
                    </span>
                  </div>
                </TooltipTrigger>
                <TooltipContent side="right">
                  {user.username} · {user.role}
                </TooltipContent>
              </Tooltip>
            ) : (
              <div className="flex items-center gap-3 rounded-lg px-2 py-1.5">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#007EA7]/20">
                  <span className="text-xs font-semibold uppercase text-[#007EA7]">
                    {user.username.slice(0, 2)}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-white">
                    {user.username}
                  </p>
                  <Badge
                    variant={roleBadgeVariant(user.role)}
                    className="mt-0.5 text-[10px]"
                  >
                    {user.role}
                  </Badge>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Collapse toggle ── */}
        <button
          onClick={onToggle}
          className={cn(
            "flex h-10 shrink-0 items-center justify-center border-t border-[#323840]",
            "text-slate-500 hover:bg-white/5 hover:text-slate-300 transition-colors",
            "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#007EA7]/70"
          )}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? (
            <ChevronRight className="size-4" aria-hidden="true" />
          ) : (
            <ChevronLeft className="size-4" aria-hidden="true" />
          )}
        </button>
      </aside>
    </TooltipProvider>
  );
}

// ── Mobile drawer ─────────────────────────────────────────

interface MobileSidebarProps {
  open: boolean;
  onClose: () => void;
}

export function MobileSidebar({ open, onClose }: MobileSidebarProps) {
  const { user } = useAuth();
  const navItems = user ? getNavItems(user.role) : [];
  const location = useLocation();

  const handleNavClick = useCallback(() => onClose(), [onClose]);

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <div
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[248px] flex-col",
          "bg-[#040F25] border-r border-[#323840] shadow-2xl lg:hidden",
          "transition-transform duration-200 ease-in-out",
          open ? "translate-x-0" : "-translate-x-full"
        )}
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation"
      >
        <div className="flex h-16 items-center gap-3 border-b border-[#323840] px-4">
          <div className="flex size-8 items-center justify-center rounded-lg bg-[#007EA7]">
            <Shield className="size-4 text-white" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">CertVerify</p>
            <p className="text-[11px] text-slate-500">Blockchain System</p>
          </div>
          <button
            onClick={onClose}
            className="ml-auto rounded-md p-1 text-slate-500 hover:text-slate-300"
            aria-label="Close navigation"
          >
            <ChevronLeft className="size-5" />
          </button>
        </div>

        <nav
          className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-3"
          onClick={handleNavClick}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.to === "/dashboard"
                ? location.pathname === "/" || location.pathname === "/dashboard"
                : location.pathname === item.to ||
                  location.pathname.startsWith(item.to + "/");

            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-[#007EA7]/20 text-white"
                    : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
                )}
                aria-current={isActive ? "page" : undefined}
              >
                <Icon
                  className={cn(
                    "size-4 shrink-0",
                    isActive ? "text-[#007EA7]" : "text-slate-500"
                  )}
                />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        {user && (
          <div className="shrink-0 border-t border-[#323840] p-3">
            <div className="flex items-center gap-3 px-2 py-1.5">
              <div className="flex size-8 items-center justify-center rounded-lg bg-[#007EA7]/20">
                <span className="text-xs font-semibold uppercase text-[#007EA7]">
                  {user.username.slice(0, 2)}
                </span>
              </div>
              <div>
                <p className="text-[13px] font-medium text-white">{user.username}</p>
                <Badge variant={roleBadgeVariant(user.role)} className="text-[10px]">
                  {user.role}
                </Badge>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

// ── Collapse state hook ───────────────────────────────────

export function useSidebarState() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggle = useCallback(() => setCollapsed((c) => !c), []);
  const openMobile = useCallback(() => setMobileOpen(true), []);
  const closeMobile = useCallback(() => setMobileOpen(false), []);

  return { collapsed, toggle, mobileOpen, openMobile, closeMobile };
}
