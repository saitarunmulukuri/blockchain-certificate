/**
 * ProblemSection — "The Problem" landing section.
 *
 * Section ID: #problem (navbar "Product" destination)
 *
 * Purpose: Explain that digital certificates can be altered while
 * preserving visual appearance, and introduce the fingerprint approach.
 *
 * Features:
 *  - 2-column header utilizing desktop horizontal space with a "Verification Dilemma" comparison card.
 *  - 3-column equal grid across full container width for the integrity pipeline.
 *  - Deterministic trust guarantee banner at bottom.
 *
 * No fake statistics. No unsupported security claims.
 */
import { AlertTriangle, CheckCircle2, FileText, Fingerprint, Lock, ShieldCheck } from "lucide-react";

export function ProblemSection() {
  return (
    <section
      id="problem"
      aria-labelledby="problem-heading"
      className="landing-section landing-section--light"
    >
      <div className="landing-container">
        {/* ── Section header: 2-column on desktop to utilize horizontal space ── */}
        <div className="prob-header-row">
          <div className="prob-header-copy">
            <p className="lp-eyebrow">The Problem</p>
            <h2 id="problem-heading" className="lp-heading">
              A certificate can look authentic.
              <span className="lp-heading__accent"> That doesn't prove it hasn't been altered.</span>
            </h2>
            <p className="lp-subtext">
              Digital certificates can be copied or modified while preserving their visual
              appearance. Verification needs a trusted reference for the certificate's integrity.
            </p>
          </div>

          {/* ── Visual Dilemma Card (Fills right space with high-value technical insight) ── */}
          <div className="prob-dilemma-card" aria-label="Visual inspection vs cryptographic verification comparison">
            <div className="prob-dilemma-head">
              <span className="prob-dilemma-title">The Verification Dilemma</span>
              <span className="prob-dilemma-badge">Core Insight</span>
            </div>
            <div className="prob-dilemma-comparison">
              <div className="prob-dilemma-item prob-dilemma-item--warn">
                <div className="prob-dilemma-icon-wrap prob-dilemma-icon-wrap--warn" aria-hidden="true">
                  <AlertTriangle className="size-4 text-amber-600" />
                </div>
                <div>
                  <p className="prob-dilemma-item-title text-amber-900 font-semibold text-xs uppercase tracking-wider">
                    Visual Inspection Fails
                  </p>
                  <p className="prob-dilemma-item-desc text-slate-600 text-xs mt-0.5 leading-relaxed">
                    Fonts, signatures, and university crests can be visually cloned in seconds. Human review cannot detect byte-level tampering.
                  </p>
                </div>
              </div>

              <div className="prob-dilemma-item prob-dilemma-item--trust">
                <div className="prob-dilemma-icon-wrap prob-dilemma-icon-wrap--trust" aria-hidden="true">
                  <ShieldCheck className="size-4 text-[#007EA7]" />
                </div>
                <div>
                  <p className="prob-dilemma-item-title text-[#007EA7] font-semibold text-xs uppercase tracking-wider">
                    Cryptographic Certainty
                  </p>
                  <p className="prob-dilemma-item-desc text-slate-600 text-xs mt-0.5 leading-relaxed">
                    Even a 1-character modification fundamentally breaks the certificate's SHA-256 hash, making unauthorized edits impossible to conceal.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ── 3 Steps Aligned Equally Across Full Container Width ── */}
        <div className="prob-cards-grid" aria-label="Three-stage integrity pipeline">
          {/* Step 1: Certificate */}
          <div className="prob-card">
            <div className="prob-card__top">
              <span className="prob-card__step">01 · Issuance</span>
              <div className="prob-card__icon" aria-hidden="true">
                <FileText className="size-5" />
              </div>
            </div>
            <h3 className="prob-card__title">Certificate</h3>
            <p className="prob-card__desc">
              A digital document is issued. Its visual appearance alone cannot prove it hasn't been changed since issuance.
            </p>
            <div className="prob-card__footer">
              <span className="prob-card__tag prob-card__tag--warn">
                Off-Chain Vulnerability
              </span>
            </div>
          </div>

          {/* Step 2: SHA-256 Fingerprint */}
          <div className="prob-card prob-card--accent">
            <div className="prob-card__top">
              <span className="prob-card__step prob-card__step--accent">02 · Cryptographic Hash</span>
              <div className="prob-card__icon prob-card__icon--accent" aria-hidden="true">
                <Fingerprint className="size-5" />
              </div>
            </div>
            <h3 className="prob-card__title">SHA-256 Fingerprint</h3>
            <p className="prob-card__desc">
              The certificate file is converted into a fixed-length cryptographic fingerprint. Any change to the file produces a completely different fingerprint.
            </p>
            <div className="prob-card__footer">
              <span className="prob-card__tag prob-card__tag--accent">
                Deterministic Anchor
              </span>
            </div>
          </div>

          {/* Step 3: Trusted Record */}
          <div className="prob-card">
            <div className="prob-card__top">
              <span className="prob-card__step">03 · Immutable Ledger</span>
              <div className="prob-card__icon" aria-hidden="true">
                <Lock className="size-5" />
              </div>
            </div>
            <h3 className="prob-card__title">Trusted Record</h3>
            <p className="prob-card__desc">
              The fingerprint is recorded on a blockchain. A verifier can later compare a submitted certificate's fingerprint against this record.
            </p>
            <div className="prob-card__footer">
              <span className="prob-card__tag prob-card__tag--success">
                Tamper-Proof Ground Truth
              </span>
            </div>
          </div>
        </div>

        {/* ── Bottom Trust Callout Bar ── */}
        <div className="prob-trust-banner" aria-hidden="true">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-4 text-[#007EA7] flex-shrink-0" />
            <span className="font-semibold text-slate-800">Deterministic Mathematical Proof:</span>
            <span className="text-slate-600">CertVerify anchors cryptographic hashes, leaving original certificates private and off-chain.</span>
          </div>
          <span className="text-xs text-slate-500 font-mono tracking-tight hidden md:inline-block">
            SHA-256 · Smart Contract Registry · Off-Chain Privacy
          </span>
        </div>
      </div>
    </section>
  );
}
