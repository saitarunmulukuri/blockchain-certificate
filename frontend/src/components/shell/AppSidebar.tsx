import { useCallback } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Shield,
  Sun,
  LogOut,
  PanelLeftClose,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { ROLE_NAVIGATION, type NavItemConfig } from "./navigationConfig";
import { RoleBadge } from "@/components/ui/RoleBadge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TooltipProvider,
} from "@/components/ui/tooltip";

interface AppSidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

interface MobileSidebarProps {
  open: boolean;
  onClose: () => void;
}

/** Individual navigation item rendered in expanded or collapsed mode */
function SidebarNavItem({
  item,
  collapsed,
  onClick,
}: {
  item: NavItemConfig;
  collapsed: boolean;
  onClick?: () => void;
}) {
  const location = useLocation();
  const Icon = item.icon;

  const isActive =
    item.to === "/dashboard"
      ? location.pathname === "/dashboard"
      : location.pathname === item.to ||
        location.pathname.startsWith(item.to + "/");

  const navLink = (
    <NavLink
      to={item.to}
      onClick={onClick}
      className={cn(
        "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]",
        isActive
          ? "bg-[#007EA7] text-white shadow-sm font-semibold"
          : "text-slate-300 hover:bg-[#232830] hover:text-white",
        collapsed && "justify-center px-2 py-2.5"
      )}
      aria-current={isActive ? "page" : undefined}
    >
      <Icon
        className={cn(
          "shrink-0 transition-colors",
          collapsed ? "size-5" : "size-4",
          isActive ? "text-white" : "text-slate-400 group-hover:text-white"
        )}
        aria-hidden="true"
      />
      {!collapsed && (
        <span className="truncate tracking-tight">{item.label}</span>
      )}
      {item.badge && !collapsed && (
        <span className="ml-auto rounded bg-[#323840] px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
          {item.badge}
        </span>
      )}
    </NavLink>
  );

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{navLink}</TooltipTrigger>
        <TooltipContent side="right" sideOffset={12} className="font-medium bg-[#040F25] text-white border border-[#323840]">
          {item.label}
        </TooltipContent>
      </Tooltip>
    );
  }

  return navLink;
}

/** Desktop sidebar component inspired by Sidebar 9 */
export function AppSidebar({ collapsed, onToggle }: AppSidebarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const roleConfig = user ? ROLE_NAVIGATION[user.role] : null;

  const handleLogout = useCallback(() => {
    logout();
    navigate("/login", { replace: true });
  }, [logout, navigate]);

  return (
    <TooltipProvider delayDuration={150}>
      <aside
        className={cn(
          "relative flex h-full flex-col bg-[#040F25] border-r border-[#323840] select-none",
          "transition-[width] duration-200 ease-in-out shrink-0",
          collapsed ? "w-[72px]" : "w-[260px]"
        )}
        aria-label="Application navigation"
      >
        {/* ── 1. Top Brand Header (Single Desktop Sidebar Toggle) ── */}
        <div className="flex h-[72px] shrink-0 items-center border-b border-[#323840] px-3">
          {collapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={onToggle}
                  aria-expanded={false}
                  aria-label="Expand sidebar"
                  className={cn(
                    "group flex size-12 mx-auto items-center justify-center rounded-lg transition-colors",
                    "hover:bg-[#232830] active:bg-[#2a303a]",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7] focus-visible:ring-offset-2 focus-visible:ring-offset-[#040F25]"
                  )}
                >
                  <div className="flex size-9 items-center justify-center rounded-lg bg-[#007EA7] shadow-sm transition-transform duration-150 group-hover:scale-105">
                    <Shield className="size-5 text-white" aria-hidden="true" />
                  </div>
                </button>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={12} className="bg-[#040F25] text-white border border-[#323840]">
                Expand sidebar
              </TooltipContent>
            </Tooltip>
          ) : (
            <button
              type="button"
              onClick={onToggle}
              aria-expanded={true}
              aria-label="Collapse sidebar"
              className={cn(
                "group flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors",
                "hover:bg-[#232830] active:bg-[#2a303a]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7] focus-visible:ring-offset-2 focus-visible:ring-offset-[#040F25]"
              )}
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#007EA7] shadow-sm transition-transform duration-150 group-hover:scale-105">
                <Shield className="size-5 text-white" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-base font-bold tracking-tight text-white group-hover:text-slate-100">
                    CertVerify
                  </span>
                  <span className="rounded bg-[#232830] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#007EA7] border border-[#323840]">
                    v0.1
                  </span>
                </div>
                <p className="truncate text-[11px] font-medium text-slate-400 group-hover:text-slate-300">
                  Security Infrastructure
                </p>
              </div>
            </button>
          )}
        </div>

        {/* ── 2. Profile Area Near Top ── */}
        {user && (
          <div
            className={cn(
              "shrink-0 border-b border-[#323840] p-3",
              collapsed ? "flex justify-center" : ""
            )}
          >
            {collapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => navigate("/profile")}
                    className={cn(
                      "flex size-10 items-center justify-center rounded-lg bg-[#232830] border border-[#323840] transition-colors",
                      "hover:border-[#007EA7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
                    )}
                    aria-label={`Profile: ${user.username} (${user.role})`}
                  >
                    <span className="text-xs font-bold uppercase text-[#007EA7]">
                      {user.username.slice(0, 2)}
                    </span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={12} className="bg-[#040F25] text-white border border-[#323840]">
                  <div className="text-xs">
                    <p className="font-semibold text-white">{user.username}</p>
                    <div className="mt-1">
                      <RoleBadge role={user.role} theme="dark" />
                    </div>
                  </div>
                </TooltipContent>
              </Tooltip>
            ) : (
              <div
                onClick={() => navigate("/profile")}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    navigate("/profile");
                  }
                }}
                className={cn(
                  "flex items-center gap-3 rounded-lg bg-[#232830]/70 border border-[#323840] p-2.5 transition-colors cursor-pointer",
                  "hover:border-[#007EA7]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
                )}
                aria-label="View user profile"
              >
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#007EA7]/20 border border-[#007EA7]/30">
                  <span className="text-xs font-bold uppercase text-[#007EA7]">
                    {user.username.slice(0, 2)}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-white">
                    {user.username}
                  </p>
                  <div className="mt-1">
                    <RoleBadge role={user.role} theme="dark" />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── 3. Navigation Sections ── */}
        <nav
          className="flex flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden p-3"
          aria-label="Main application menu"
        >
          {roleConfig?.sections.map((section, idx) => (
            <div key={idx} className="flex flex-col gap-1">
              {section.sectionLabel && !collapsed && (
                <div className="px-2 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {section.sectionLabel}
                </div>
              )}
              {collapsed && idx > 0 && (
                <div className="my-1.5 h-px bg-[#323840]" aria-hidden="true" />
              )}
              {section.items.map((item) => (
                <SidebarNavItem
                  key={item.to}
                  item={item}
                  collapsed={collapsed}
                />
              ))}
            </div>
          ))}
        </nav>

        {/* ── 4. Bottom Actions Cluster ── */}
        <div className="shrink-0 border-t border-[#323840] p-3 flex flex-col gap-1.5 bg-[#040F25]">
          {/* Quick Action / Plus Button (Role-Aware) */}
          {roleConfig?.quickAction && (
            collapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <NavLink
                    to={roleConfig.quickAction.to}
                    className={cn(
                      "flex size-10 items-center justify-center rounded-lg bg-[#007EA7] text-white transition-all shadow-sm",
                      "hover:bg-[#006A8E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    )}
                    aria-label={roleConfig.quickAction.label}
                  >
                    <roleConfig.quickAction.icon className="size-5" aria-hidden="true" />
                  </NavLink>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={12} className="bg-[#040F25] text-white border border-[#323840]">
                  <p className="font-semibold">{roleConfig.quickAction.label}</p>
                  <p className="text-[11px] text-slate-400">{roleConfig.quickAction.description}</p>
                </TooltipContent>
              </Tooltip>
            ) : (
              <NavLink
                to={roleConfig.quickAction.to}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg bg-[#007EA7] px-3 py-2 text-xs font-semibold text-white shadow-sm transition-all",
                  "hover:bg-[#006A8E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]/50"
                )}
                aria-label={roleConfig.quickAction.label}
              >
                <roleConfig.quickAction.icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{roleConfig.quickAction.label}</span>
              </NavLink>
            )
          )}

          {/* Bottom Navigation (Profile, Settings) */}
          {roleConfig?.bottomItems.map((item) => (
            <SidebarNavItem
              key={item.to}
              item={item}
              collapsed={collapsed}
            />
          ))}

          {/* Theme Indicator / Action */}
          {collapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    "flex size-10 items-center justify-center rounded-lg text-slate-400 transition-colors",
                    "hover:bg-[#232830] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
                  )}
                  aria-label="Theme: Enterprise Light"
                >
                  <Sun className="size-5" aria-hidden="true" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={12} className="bg-[#040F25] text-white border border-[#323840]">
                Theme: Enterprise Light
              </TooltipContent>
            </Tooltip>
          ) : (
            <div className="flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-slate-400">
              <span className="flex items-center gap-2.5">
                <Sun className="size-4 text-slate-400" aria-hidden="true" />
                <span>Enterprise Light</span>
              </span>
              <span className="rounded bg-[#232830] px-1.5 py-0.5 text-[10px] text-slate-400 border border-[#323840]">
                Active
              </span>
            </div>
          )}

          {/* Logout Action */}
          {collapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={handleLogout}
                  className={cn(
                    "flex size-10 items-center justify-center rounded-lg text-rose-400 transition-colors",
                    "hover:bg-rose-950/40 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  )}
                  aria-label="Sign out"
                >
                  <LogOut className="size-5" aria-hidden="true" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={12} className="bg-[#040F25] text-white border border-[#323840]">
                Sign out
              </TooltipContent>
            </Tooltip>
          ) : (
            <button
              onClick={handleLogout}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-rose-400 transition-colors",
                "hover:bg-rose-950/30 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              )}
              aria-label="Sign out"
            >
              <LogOut className="size-4 shrink-0" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          )}

        </div>
      </aside>
    </TooltipProvider>
  );
}

/** Mobile Off-Canvas Drawer Component */
export function MobileSidebar({ open, onClose }: MobileSidebarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const roleConfig = user ? ROLE_NAVIGATION[user.role] : null;

  const handleLogout = useCallback(() => {
    onClose();
    logout();
    navigate("/login", { replace: true });
  }, [logout, navigate, onClose]);

  return (
    <>
      {/* Backdrop overlay */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Drawer */}
      <div
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col bg-[#040F25] border-r border-[#323840] shadow-2xl lg:hidden",
          "transition-transform duration-200 ease-in-out",
          open ? "translate-x-0" : "-translate-x-full"
        )}
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation drawer"
      >
        {/* Brand header */}
        <div className="flex h-[72px] items-center justify-between border-b border-[#323840] px-4">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-lg bg-[#007EA7]">
              <Shield className="size-5 text-white" />
            </div>
            <div>
              <p className="text-base font-bold tracking-tight text-white">CertVerify</p>
              <p className="text-[11px] text-slate-400">Security Infrastructure</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#232830] hover:text-white"
            aria-label="Close navigation"
          >
            <PanelLeftClose className="size-5" />
          </button>
        </div>

        {/* Profile */}
        {user && (
          <div className="border-b border-[#323840] p-4">
            <div className="flex items-center gap-3 rounded-lg bg-[#232830]/80 p-3 border border-[#323840]">
              <div className="flex size-9 items-center justify-center rounded-lg bg-[#007EA7]/20 border border-[#007EA7]/40">
                <span className="text-xs font-bold uppercase text-[#007EA7]">
                  {user.username.slice(0, 2)}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">{user.username}</p>
                <div className="mt-1">
                  <RoleBadge role={user.role} theme="dark" />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Nav links */}
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-3" aria-label="Mobile menu">
          {roleConfig?.sections.map((section, idx) => (
            <div key={idx} className="flex flex-col gap-1 mb-2">
              {section.sectionLabel && (
                <div className="px-2 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {section.sectionLabel}
                </div>
              )}
              {section.items.map((item) => (
                <SidebarNavItem
                  key={item.to}
                  item={item}
                  collapsed={false}
                  onClick={onClose}
                />
              ))}
            </div>
          ))}
        </nav>

        {/* Bottom actions */}
        <div className="shrink-0 border-t border-[#323840] p-3 flex flex-col gap-2">
          {roleConfig?.quickAction && (
            <NavLink
              to={roleConfig.quickAction.to}
              onClick={onClose}
              className="flex items-center gap-2.5 rounded-lg bg-[#007EA7] px-3 py-2 text-xs font-semibold text-white shadow-sm"
            >
              <roleConfig.quickAction.icon className="size-4" />
              <span>{roleConfig.quickAction.label}</span>
            </NavLink>
          )}

          {roleConfig?.bottomItems.map((item) => (
            <SidebarNavItem
              key={item.to}
              item={item}
              collapsed={false}
              onClick={onClose}
            />
          ))}

          <button
            onClick={handleLogout}
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-rose-400 hover:bg-rose-950/40"
          >
            <LogOut className="size-4" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </>
  );
}
