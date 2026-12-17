import { Outlet } from "react-router-dom";
import { cn } from "@/lib/utils";

interface MainContentProps {
  children?: React.ReactNode;
}

export function MainContent({ children }: MainContentProps) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      aria-label="Application content"
      className={cn(
        "relative flex-1 w-full overflow-y-auto overflow-x-hidden bg-[#F8FAFC] p-4 md:p-6 lg:p-8",
        "focus-visible:outline-none focus:outline-none"
      )}
    >
      {/* Skip-to-content target for keyboard accessibility */}
      <a
        href="#main-content"
        className={cn(
          "sr-only focus:not-sr-only",
          "fixed top-4 left-4 z-50 rounded-lg bg-[#040F25] text-white px-4 py-2 text-sm font-semibold shadow-lg border border-[#323840]",
          "focus:outline-none focus:ring-2 focus:ring-[#007EA7]"
        )}
      >
        Skip to main content
      </a>

      <div className="w-full max-w-[1680px] mx-auto">
        {children ?? <Outlet />}
      </div>
    </main>
  );
}
