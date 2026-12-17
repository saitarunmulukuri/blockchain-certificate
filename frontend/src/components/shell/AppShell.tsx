import { useState, useCallback, useEffect } from "react";
import { AppSidebar, MobileSidebar } from "./AppSidebar";
import { AppNavbar } from "./AppNavbar";
import { MainContent } from "./MainContent";

const SIDEBAR_PREF_KEY = "certverify_sidebar_collapsed";

export function AppShell() {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_PREF_KEY) === "true";
    } catch {
      return false;
    }
  });

  const [mobileOpen, setMobileOpen] = useState(false);

  // Sync collapse preference
  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_PREF_KEY, String(collapsed));
    } catch {
      // Storage unavailable or blocked
    }
  }, [collapsed]);

  const toggleDesktop = useCallback(() => {
    setCollapsed((prev) => !prev);
  }, []);

  const openMobile = useCallback(() => {
    setMobileOpen(true);
  }, []);

  const closeMobile = useCallback(() => {
    setMobileOpen(false);
  }, []);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#F8FAFC]">
      {/* ── Desktop Fixed Left Sidebar ── */}
      <div className="hidden lg:flex lg:flex-col lg:shrink-0 h-full">
        <AppSidebar
          collapsed={collapsed}
          onToggle={toggleDesktop}
        />
      </div>

      {/* ── Mobile Off-Canvas Drawer ── */}
      <MobileSidebar
        open={mobileOpen}
        onClose={closeMobile}
      />

      {/* ── Right Column: Fixed Navbar + Main Content ── */}
      <div className="flex flex-1 flex-col overflow-hidden min-w-0">
        <AppNavbar
          onOpenMobile={openMobile}
        />

        <MainContent />
      </div>
    </div>
  );
}
