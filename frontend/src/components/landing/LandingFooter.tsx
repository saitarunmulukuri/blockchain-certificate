/**
 * LandingFooter — Public marketing footer for CertVerify landing page.
 *
 * Light visual system:
 * - Background: #FFFFFF
 * - Border: #E2E8F0
 * - Text: #64748B / #040F25
 */
import { Shield } from "lucide-react";
import { Link } from "react-router-dom";

export function LandingFooter() {
  const currentYear = new Date().getFullYear();

  return (
    <footer
      className="bg-white border-t border-[#E2E8F0] text-[#64748B]"
      role="contentinfo"
      aria-label="Site footer"
    >
      <div className="landing-container py-12 lg:py-16">
        {/* ── Brand row ── */}
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          {/* Brand identity */}
          <div className="flex flex-col gap-4 max-w-xs">
            <Link
              to="/"
              className="flex items-center gap-2.5 w-fit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7] rounded"
              aria-label="CertVerify — home"
            >
              <div className="flex size-8 items-center justify-center rounded-md bg-[#007EA7]/10">
                <Shield className="size-4 text-[#007EA7]" strokeWidth={2} aria-hidden />
              </div>
              <span className="text-[15px] font-semibold text-[#040F25]">
                Cert<span className="text-[#007EA7]">Verify</span>
              </span>
            </Link>
            <p className="text-[13px] leading-relaxed text-[#64748B]">
              Blockchain-based certificate verification for universities, employers, and institutions.
            </p>
          </div>

          {/* Footer nav */}
          <nav
            className="grid grid-cols-2 gap-x-12 gap-y-1 text-[13px] sm:grid-cols-3"
            aria-label="Footer navigation"
          >
            <div className="flex flex-col gap-3">
              <span className="text-[11px] font-semibold uppercase tracking-widest text-[#040F25]">
                Product
              </span>
              <FooterLink href="#how-it-works">How It Works</FooterLink>
              <FooterLink href="#security">Security</FooterLink>
              <FooterLink href="#use-cases">Use Cases</FooterLink>
            </div>
            <div className="flex flex-col gap-3">
              <span className="text-[11px] font-semibold uppercase tracking-widest text-[#040F25]">
                Account
              </span>
              <FooterLink to="/login">Sign In</FooterLink>
              <FooterLink to="/login">Get Started</FooterLink>
            </div>
            <div className="flex flex-col gap-3 col-span-2 sm:col-span-1 mt-4 sm:mt-0">
              <span className="text-[11px] font-semibold uppercase tracking-widest text-[#040F25]">
                Project
              </span>
              <span className="text-[#64748B] text-[13px]">CNS Project 97</span>
              <span className="text-[#64748B] text-[13px]">Blockchain Approach</span>
            </div>
          </nav>
        </div>

        {/* ── Bottom bar ── */}
        <div className="mt-10 pt-6 border-t border-[#E2E8F0] flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[12px] text-[#94A3B8]">
            &copy; {currentYear} CertVerify. CNS Project 97 — Blockchain-Based Certificate Verification.
          </p>
          <p className="text-[12px] text-[#94A3B8]">
            Academic project — not intended for production use.
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterLink({
  href,
  to,
  children,
}: {
  href?: string;
  to?: string;
  children: React.ReactNode;
}) {
  const cls =
    "text-[#64748B] hover:text-[#040F25] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#007EA7] rounded";

  if (to) {
    return (
      <Link to={to} className={cls}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} className={cls}>
      {children}
    </a>
  );
}

