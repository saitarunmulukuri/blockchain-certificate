/**
 * LandingNavbar — Public marketing navbar for CertVerify.
 *
 * Behaviour:
 *  - Fixed/sticky at top, z-index 50
 *  - ALWAYS solid white background — no transparent state
 *  - Height: 72px desktop (premium, compact)
 *  - Desktop: Logo | Product · How It Works · Security | Sign In · Verify Certificate
 *  - Mobile: Logo | ☰ → slide-down panel with all links
 *
 * Navigation targets (existing section IDs):
 *  Product      → #problem          (ProblemSection)
 *  How It Works → #how-it-works     (VerificationFlowSection)
 *  Security     → #security         (SecurityArchitectureSection)
 *
 * CTAs:
 *  Sign In            → /login  (ghost / text style)
 *  Verify Certificate → /login  (primary #007EA7 button)
 *
 * Smooth scroll accounts for the sticky navbar height via
 * scrollIntoView / scroll-margin-top (set via CSS on section targets).
 *
 * No new dependencies. Uses existing: React, react-router-dom, lucide-react, cn.
 */
import { useState, useEffect, useCallback, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BadgeCheck, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";

// ── Constants ─────────────────────────────────────────────
/** Navbar height in px — used for scroll-offset calculation */
const NAVBAR_H = 72;
/** Scroll depth (px) — kept for potential future use */
// const SCROLL_THRESHOLD = 20;

// ── Anchor scroll helper ───────────────────────────────────
/**
 * Smoothly scrolls to a section by its ID, offsetting for the sticky
 * navbar so the section heading is not hidden underneath it.
 *
 * Prefers native smooth scrolling; falls back to instant scroll.
 */
function scrollToSection(id: string): void {
  const el = document.getElementById(id);
  if (!el) return;

  const top =
    el.getBoundingClientRect().top + window.scrollY - NAVBAR_H - 8; // 8px breathing room

  window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
}

// ── Nav item data ──────────────────────────────────────────
const NAV_ITEMS: { label: string; target: string }[] = [
  { label: "Product",       target: "problem"    },
  { label: "How It Works",  target: "how-it-works" },
  { label: "Security",      target: "security"   },
];

// ── Component ─────────────────────────────────────────────
export function LandingNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const hamburgerRef  = useRef<HTMLButtonElement>(null);

  // Scroll detection removed — navbar is always solid white.
  // Keeping the effect stub commented out in case scroll-aware
  // behaviour is needed for future indicator logic.

  // ── Close mobile menu on viewport resize to desktop ───────
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 1024) setMobileOpen(false);
    };
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // ── Trap focus within mobile menu when open ───────────────
  useEffect(() => {
    if (!mobileOpen) return;

    // Focus first focusable element in menu
    const firstFocusable = mobileMenuRef.current?.querySelector<HTMLElement>(
      "a, button, [tabindex]:not([tabindex='-1'])"
    );
    firstFocusable?.focus();

    // Close on Escape
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
        hamburgerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  // ── Lock body scroll when mobile menu is open ────────────
  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  // ── Handlers ─────────────────────────────────────────────
  const closeMobile = useCallback(() => setMobileOpen(false), []);

  const handleAnchorClick = useCallback(
    (target: string) => {
      closeMobile();
      // Small timeout so mobile menu finishes closing before scrolling
      setTimeout(() => scrollToSection(target), mobileOpen ? 80 : 0);
    },
    [closeMobile, mobileOpen]
  );

  const handleCTAClick = useCallback(
    (path: string) => {
      closeMobile();
      navigate(path);
    },
    [closeMobile, navigate]
  );

  return (
    <>
      {/* ═══════════════════════════════════════════════════════
          NAVBAR HEADER
          ═══════════════════════════════════════════════════════ */}
      <header
        role="banner"
        className={cn(
          // Layout
          "fixed top-0 left-0 right-0 z-50",
          // Transition
          "transition-all duration-300 ease-in-out",
        // Always solid white — no transparent state
          "bg-white",
          "border-b border-[#E2E8F0]",
          "shadow-[0_1px_3px_0_rgb(0_0_0/0.06)]",
        )}
      >
        <div className="landing-container">
          <div
            className="flex items-center justify-between"
            style={{ height: `${NAVBAR_H}px` }}
          >
            {/* ── BRAND ──────────────────────────────────────── */}
            <Link
              to="/"
              aria-label="CertVerify — return to home"
              className={cn(
                "flex items-center gap-2.5 shrink-0",
                "rounded-md focus-visible:outline-none",
                "focus-visible:ring-2 focus-visible:ring-[#007EA7] focus-visible:ring-offset-2",
                "group select-none"
              )}
            >
              {/* Icon mark */}
              <div
                className={cn(
                  "flex items-center justify-center",
                  "size-[34px] rounded-[7px] shrink-0",
                  "bg-[#007EA7]/10",
                  "transition-colors duration-200",
                  "group-hover:bg-[#007EA7]/15"
                )}
                aria-hidden="true"
              >
                <BadgeCheck
                  className="size-[18px] text-[#007EA7]"
                  strokeWidth={1.75}
                />
              </div>

              {/* Wordmark */}
              <span
                className={cn(
                  "text-[15.5px] font-semibold leading-none tracking-[-0.01em] text-[#040F25]"
                )}
              >
                Cert
                <span className="text-[#007EA7]">Verify</span>
              </span>
            </Link>

            {/* ── DESKTOP NAV LINKS ───────────────────────────── */}
            <nav
              aria-label="Primary navigation"
              className="hidden lg:flex items-center gap-0.5"
            >
              {NAV_ITEMS.map(({ label, target }) => (
                <DesktopNavItem
                  key={target}
                  label={label}
                  onClick={() => handleAnchorClick(target)}
                />
              ))}
            </nav>

            {/* ── DESKTOP CTAs ────────────────────────────────── */}
            <div className="hidden lg:flex items-center gap-2">
              {/* Sign In — ghost / text */}
              <button
                type="button"
                onClick={() => handleCTAClick("/login")}
                className={cn(
                  "inline-flex items-center h-9 px-4 rounded-md",
                  "text-[13.5px] font-medium leading-none",
                  "transition-colors duration-150",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7] focus-visible:ring-offset-2",
                  "text-[#334155] hover:text-[#040F25] hover:bg-[#F1F5F9]"
                )}
              >
                Sign In
              </button>

              {/* Verify Certificate — primary CTA */}
              <button
                type="button"
                onClick={() => handleCTAClick("/login")}
                className={cn(
                  "inline-flex items-center h-9 px-4 rounded-md",
                  "text-[13.5px] font-medium leading-none text-white",
                  "bg-[#007EA7]",
                  "hover:bg-[#006A8E]",
                  "transition-colors duration-150",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7] focus-visible:ring-offset-2",
                  "shadow-[0_1px_2px_0_rgb(0_126_167/0.25)]"
                )}
              >
                Verify Certificate
              </button>
            </div>

            {/* ── MOBILE HAMBURGER ────────────────────────────── */}
            <button
              ref={hamburgerRef}
              type="button"
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileOpen}
              aria-controls="landing-mobile-nav"
              onClick={() => setMobileOpen((v) => !v)}
              className={cn(
                "lg:hidden",
                "flex items-center justify-center",
                "size-10 rounded-md -mr-1",
                "transition-colors duration-150",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]",
                "text-[#040F25] hover:bg-[#F1F5F9]"
              )}
            >
              <span aria-hidden="true">
                {mobileOpen ? (
                  <X className="size-5" strokeWidth={1.75} />
                ) : (
                  <Menu className="size-5" strokeWidth={1.75} />
                )}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* ═══════════════════════════════════════════════════════
          MOBILE MENU OVERLAY
          Rendered outside the header to cover full viewport.
          ═══════════════════════════════════════════════════════ */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          aria-hidden="true"
          onClick={closeMobile}
        />
      )}

      <div
        id="landing-mobile-nav"
        ref={mobileMenuRef}
        role="navigation"
        aria-label="Mobile navigation"
        aria-hidden={!mobileOpen}
        className={cn(
          // Position — sits directly below the navbar
          "fixed left-0 right-0 z-40 lg:hidden",
          // Background
          "bg-white border-b border-[#E2E8F0]",
          "shadow-[0_4px_12px_0_rgb(0_0_0/0.08)]",
          // Slide animation
          "transition-all duration-200 ease-in-out origin-top",
          mobileOpen
            ? "opacity-100 translate-y-0 pointer-events-auto"
            : "opacity-0 -translate-y-1 pointer-events-none"
        )}
        style={{ top: `${NAVBAR_H}px` }}
      >
        <div className="landing-container py-3 pb-5">
          {/* Nav links */}
          <ul className="flex flex-col" role="list">
            {NAV_ITEMS.map(({ label, target }) => (
              <li key={target}>
                <button
                  type="button"
                  onClick={() => handleAnchorClick(target)}
                  tabIndex={mobileOpen ? 0 : -1}
                  className={cn(
                    "w-full text-left",
                    "flex items-center h-11 px-3 rounded-md",
                    "text-[14.5px] font-medium text-[#334155]",
                    "hover:text-[#040F25] hover:bg-[#F1F5F9]",
                    "transition-colors duration-150",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
                  )}
                >
                  {label}
                </button>
              </li>
            ))}
          </ul>

          {/* Divider */}
          <div className="my-3 border-t border-[#E2E8F0]" role="separator" />

          {/* CTA buttons */}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => handleCTAClick("/login")}
              tabIndex={mobileOpen ? 0 : -1}
              className={cn(
                "w-full flex items-center justify-center",
                "h-11 rounded-md px-4",
                "text-[14px] font-medium text-[#040F25]",
                "border border-[#E2E8F0]",
                "hover:bg-[#F1F5F9]",
                "transition-colors duration-150",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
              )}
            >
              Sign In
            </button>

            <button
              type="button"
              onClick={() => handleCTAClick("/login")}
              tabIndex={mobileOpen ? 0 : -1}
              className={cn(
                "w-full flex items-center justify-center",
                "h-11 rounded-md px-4",
                "text-[14px] font-medium text-white",
                "bg-[#007EA7] hover:bg-[#006A8E]",
                "transition-colors duration-150",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7] focus-visible:ring-offset-2",
                "shadow-[0_1px_3px_0_rgb(0_126_167/0.3)]"
              )}
            >
              Verify Certificate
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

// ── Sub-components ────────────────────────────────────────

interface DesktopNavItemProps {
  label: string;
  onClick: () => void;
}

function DesktopNavItem({ label, onClick }: DesktopNavItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center h-9 px-3.5 rounded-md",
        "text-[13.5px] font-medium leading-none",
        "transition-colors duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]",
        "text-[#475569] hover:text-[#040F25] hover:bg-[#F1F5F9]"
      )}
    >
      {label}
    </button>
  );
}
