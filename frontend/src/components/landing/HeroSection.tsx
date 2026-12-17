/**
 * HeroSection — CertVerify landing page hero.
 *
 * Layout: two-column on desktop (text left ≈42%, visual right ≈58%).
 *         stacked on mobile (text → visual).
 *
 * Visual stage: houses the Certificate3D component (STEP 4).
 * Idle float and pointer tilt are managed inside Certificate3D.
 *
 * Copy:
 *   Eyebrow : BLOCKCHAIN-BASED CERTIFICATE VERIFICATION
 *   H1      : Verify what matters. / Trust what you can prove.
 *   Body    : Verify digital certificates against a tamper-evident
 *             blockchain record using SHA-256 certificate fingerprints.
 *   CTA 1   : Verify a Certificate  → /login
 *   CTA 2   : See How It Works      → #how-it-works (smooth scroll)
 *   Tech tag: SHA-256 • Blockchain • Tamper Detection
 */
import { useNavigate } from "react-router-dom";
import { Certificate3D } from "@/components/landing/Certificate3D";

// ── Shared scroll helper ───────────────────────────────────
const NAVBAR_H = 72;

function scrollToSection(id: string): void {
  const el = document.getElementById(id);
  if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY - NAVBAR_H - 8;
  window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
}

// ── Decorative metadata atoms for the visual stage ────────
const HASH_PREVIEW = "3a9f2c8b1d…e47a";

// ── Component ─────────────────────────────────────────────
export function HeroSection() {
  const navigate = useNavigate();

  return (
    <section
      id="hero"
      aria-labelledby="hero-heading"
      className="hero-section"
    >
      {/* ── Background decoration (purely visual, aria-hidden) ── */}
      <div className="hero-bg-decoration" aria-hidden="true">
        {/* Soft radial glow — top right, near the visual stage */}
        <div className="hero-glow hero-glow--primary" />
        {/* Secondary glow — bottom left, subtle */}
        <div className="hero-glow hero-glow--secondary" />
        {/* Extremely subtle dot grid */}
        <div className="hero-grid" />
      </div>

      {/* ── Content wrapper ─────────────────────────────────── */}
      <div className="landing-container hero-inner">

        {/* ════════════════════════════════════════════════════
            TEXT COLUMN (left ≈42%)
            ════════════════════════════════════════════════════ */}
        <div className="hero-text-col">

          {/* Eyebrow */}
          <p className="hero-eyebrow" aria-hidden="false">
            Blockchain-Based Certificate Verification
          </p>

          {/* Primary H1 — deliberate two-line composition on desktop */}
          <h1 id="hero-heading" className="hero-headline">
            Verify what matters.
            <span className="hero-headline__line2">
              Trust what you can prove.
            </span>
          </h1>

          {/* Supporting text */}
          <p className="hero-body">
            Verify digital certificates against a tamper-evident blockchain
            record using SHA-256 certificate fingerprints.
          </p>

          {/* CTA group */}
          <div className="hero-cta-group" role="group" aria-label="Get started">
            {/* Primary: Verify a Certificate */}
            <button
              type="button"
              onClick={() => navigate("/login")}
              className="hero-cta hero-cta--primary"
            >
              Verify a Certificate
            </button>

            {/* Secondary: See How It Works */}
            <button
              type="button"
              onClick={() => scrollToSection("how-it-works")}
              className="hero-cta hero-cta--secondary"
            >
              See How It Works
            </button>
          </div>

          {/* Technology tag line */}
          <p className="hero-tech-line" aria-label="Technologies used">
            <span>SHA-256</span>
            <span className="hero-tech-sep" aria-hidden="true">•</span>
            <span>Blockchain</span>
            <span className="hero-tech-sep" aria-hidden="true">•</span>
            <span>Tamper Detection</span>
          </p>
        </div>

        {/* ════════════════════════════════════════════════════
            VISUAL COLUMN (right ≈58%)
            Certificate3D is rendered inside hero-stage.
            The outer stage, ambient ring, and SHA-256 chip
            are preserved from the existing hero composition.
            ════════════════════════════════════════════════════ */}
        <div className="hero-visual-col" aria-hidden="true">
          <div className="hero-stage">

            {/* Outer ambient ring */}
            <div className="hero-stage__ambient-ring" />


            {/* Certificate3D — STEP 4 premium 3D certificate */}
            <Certificate3D />


            {/* ── SHA-256 fingerprint chip — bottom-left ────── */}
            <div className="hero-chip hero-chip--hash">
              <span className="hero-chip__dot hero-chip__dot--blue" />
              <div>
                <p className="hero-chip__label">SHA-256 Fingerprint</p>
                <p className="hero-chip__value">{HASH_PREVIEW}</p>
              </div>
            </div>
          </div>
        </div>
        {/* end visual col */}
      </div>
      {/* end landing-container */}
    </section>
  );
}
