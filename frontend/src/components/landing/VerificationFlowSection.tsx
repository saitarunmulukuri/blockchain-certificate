/**
 * VerificationFlowSection — "How It Works" section.
 *
 * Section ID: #how-it-works (navbar destination)
 *
 * Four numbered steps: Upload → SHA-256 → Blockchain Record → Compare
 * SHA-256 is visually marked as the central cryptographic bridge.
 */
export function VerificationFlowSection() {
  const steps = [
    {
      num: "01",
      title: "Upload",
      desc: "The certificate is submitted for verification.",
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          <polyline points="17 8 12 3 7 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          <line x1="12" y1="3" x2="12" y2="15" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
      ),
      isSha256: false,
    },
    {
      num: "02",
      title: "SHA-256",
      desc: "The certificate file is converted into a cryptographic fingerprint. Any change to the file produces a different fingerprint.",
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="11" width="18" height="11" rx="2" stroke="currentColor" strokeWidth="1.5"/>
          <path d="M7 11V7a5 5 0 0110 0v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
          <circle cx="12" cy="16" r="1.5" fill="currentColor"/>
        </svg>
      ),
      isSha256: true,
    },
    {
      num: "03",
      title: "Blockchain Record",
      desc: "The fingerprint is stored on-chain as the trusted integrity reference.",
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="2" y="7" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.5"/>
          <rect x="9" y="7" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.5"/>
          <rect x="16" y="7" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.5"/>
          <path d="M8 10h1M15 10h1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
          <path d="M7 17h10" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeDasharray="2 2"/>
        </svg>
      ),
      isSha256: false,
    },
    {
      num: "04",
      title: "Compare",
      desc: "A submitted certificate is hashed again and compared with the recorded fingerprint.",
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M9 12l2 2 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.5"/>
        </svg>
      ),
      isSha256: false,
    },
  ];

  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="landing-section landing-section--secondary"
    >
      <div className="landing-container">
        {/* ── Section header ─── */}
        <div className="lp-section-header">
          <p className="lp-eyebrow">How It Works</p>
          <h2 id="how-it-works-heading" className="lp-heading">
            From certificate to verifiable proof.
          </h2>
          <p className="lp-subtext">
            SHA-256 is the cryptographic bridge between the certificate file and
            its blockchain integrity record.
          </p>
        </div>

        {/* ── Steps grid ─── */}
        <div className="flow-steps">
          {steps.map((step, i) => (
            <div
              key={step.num}
              className={`flow-step${step.isSha256 ? " flow-step--sha256" : ""}`}
            >
              {/* Connector line between steps */}
              {i < steps.length - 1 && (
                <div className="flow-step__connector" aria-hidden="true" />
              )}

              <div className="flow-step__num" aria-hidden="true">{step.num}</div>

              <div className="flow-step__icon-wrap" aria-hidden="true">
                {step.icon}
              </div>

              <div className="flow-step__content">
                <p className="flow-step__title">{step.title}</p>
                <p className="flow-step__desc">{step.desc}</p>
                {/* SHA-256 bridge badge — communicates its role as the pivotal step */}
                {step.isSha256 && (
                  <span className="flow-step__sha-badge" aria-label="SHA-256 cryptographic bridge">
                    sha-256 bridge
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
