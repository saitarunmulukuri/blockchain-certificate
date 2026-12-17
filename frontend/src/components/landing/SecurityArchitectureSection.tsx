/**
 * SecurityArchitectureSection — "Security" light section.
 *
 * Section ID: #security (navbar "Security" destination)
 *
 * Explains SHA-256, Blockchain, Off-Chain Storage, and Auditability
 * with technically accurate, non-hyperbolic copy and a clean architecture diagram.
 *
 * Background: #FFFFFF (light)
 * Cards: #FFFFFF
 * Borders: #E2E8F0
 * Heading: #040F25
 * Accent: #007EA7
 */
import { FileCode, Database, HardDrive, ShieldCheck, ArrowRight } from "lucide-react";

export function SecurityArchitectureSection() {
  const pillars = [
    {
      icon: <FileCode className="size-5 text-[#007EA7]" strokeWidth={1.75} />,
      title: "SHA-256",
      body: "Creates a fixed-length fingerprint of the certificate file. Any modification to the file—however small—produces a different fingerprint.",
    },
    {
      icon: <Database className="size-5 text-[#007EA7]" strokeWidth={1.75} />,
      title: "Blockchain",
      body: "Maintains a tamper-evident record of the trusted certificate fingerprint. The registered fingerprint becomes the reference against which verification is performed.",
    },
    {
      icon: <HardDrive className="size-5 text-[#007EA7]" strokeWidth={1.75} />,
      title: "Off-Chain Storage",
      body: "The actual certificate file is kept outside the blockchain. Only the cryptographic fingerprint is recorded on-chain, keeping the blockchain lean while the integrity reference remains verifiable.",
    },
    {
      icon: <ShieldCheck className="size-5 text-[#007EA7]" strokeWidth={1.75} />,
      title: "Auditability",
      body: "Certificate registration and verification events can be traced through the system, providing a clear record of when a certificate was registered and when it was queried.",
    },
  ] as const;

  return (
    <section
      id="security"
      aria-labelledby="security-heading"
      className="landing-section landing-section--light"
    >
      <div className="landing-container">
        {/* Header: 2-column on desktop for horizontal balance */}
        <div className="sec-header-row">
          <div className="sec-header-copy">
            <p className="lp-eyebrow">Security Architecture</p>
            <h2 id="security-heading" className="lp-heading">
              Security built around verifiable integrity.
            </h2>
            <p className="lp-subtext">
              CertVerify combines cryptographic hashing, blockchain record-keeping, and
              auditable event tracing to provide a reliable integrity reference for digital certificates.
            </p>
          </div>

          <div className="sec-header-spec-card" aria-hidden="true">
            <div className="sec-spec-card-head">
              <span className="sec-spec-title">Architecture Principles</span>
              <span className="sec-spec-badge">3-Tier Model</span>
            </div>
            <div className="sec-spec-items">
              <div className="sec-spec-item">
                <span className="sec-spec-num">01</span>
                <span className="sec-spec-text">Off-Chain Privacy: Original documents never leave institutional storage</span>
              </div>
              <div className="sec-spec-item">
                <span className="sec-spec-num">02</span>
                <span className="sec-spec-text">On-Chain Reference: Only immutable SHA-256 hashes are registered</span>
              </div>
              <div className="sec-spec-item">
                <span className="sec-spec-num">03</span>
                <span className="sec-spec-text">Deterministic Audit: Instant mathematical match with auditable trail</span>
              </div>
            </div>
          </div>
        </div>

        {/* Clean Architecture Diagram Card */}
        <div className="sec-arch-diagram" aria-label="Security architecture flow diagram">
          <div className="sec-arch-tier">
            <div className="sec-arch-tier__badge">Layer 01 · Off-Chain</div>
            <p className="sec-arch-tier__title">Document Storage</p>
            <p className="sec-arch-tier__desc">Original certificates remain in institutional repositories or recipient control</p>
          </div>

          <div className="sec-arch-connector" aria-hidden="true">
            <span className="sec-arch-connector__label">SHA-256 Digest</span>
            <div className="sec-arch-connector__line">
              <ArrowRight className="size-3.5 text-[#007EA7]" />
            </div>
          </div>

          <div className="sec-arch-tier sec-arch-tier--accent">
            <div className="sec-arch-tier__badge sec-arch-tier__badge--accent">Layer 02 · Cryptographic Ledger</div>
            <p className="sec-arch-tier__title">Blockchain Registry</p>
            <p className="sec-arch-tier__desc">Smart contract stores immutable hash references and lifecycle status</p>
          </div>

          <div className="sec-arch-connector" aria-hidden="true">
            <span className="sec-arch-connector__label">Match Query</span>
            <div className="sec-arch-connector__line">
              <ArrowRight className="size-3.5 text-[#007EA7]" />
            </div>
          </div>

          <div className="sec-arch-tier">
            <div className="sec-arch-tier__badge">Layer 03 · Verifier</div>
            <p className="sec-arch-tier__title">Deterministic Check</p>
            <p className="sec-arch-tier__desc">Instant hash comparison with auditable event verification</p>
          </div>
        </div>

        {/* Pillars grid */}
        <div className="sec-pillars">
          {pillars.map((p) => (
            <div key={p.title} className="sec-pillar">
              <div className="sec-pillar__icon" aria-hidden="true">
                {p.icon}
              </div>
              <div>
                <p className="sec-pillar__title">{p.title}</p>
                <p className="sec-pillar__body">{p.body}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Disclaimer */}
        <p className="sec-disclaimer">
          <strong className="font-semibold text-[#040F25]">Cryptographic Integrity Notice:</strong> CertVerify provides a cryptographic integrity reference. It verifies whether a submitted certificate matches a registered fingerprint. It does not independently guarantee the authenticity of certificate content.
        </p>
      </div>
    </section>
  );
}

