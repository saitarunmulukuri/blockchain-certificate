/**
 * UseCasesSection — Three professional use cases.
 *
 * Section ID: #use-cases
 *
 * Universities / Employers / Certification Bodies.
 * No invented customer names, logos, or statistics.
 */
export function UseCasesSection() {
  const cases = [
    {
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 3l9 4.5-9 4.5-9-4.5L12 3z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
          <path d="M3 12l9 4.5 9-4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M3 16.5l9 4.5 9-4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      ),
      title: "Universities",
      body: "Issue and maintain trusted verification records for academic certificates. Institutions can register certificate fingerprints on the blockchain at the point of issuance.",
      detail: "Academic credential management",
    },
    {
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="2" y="7" width="20" height="14" rx="2" stroke="currentColor" strokeWidth="1.5"/>
          <path d="M16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
          <path d="M12 12v3M10.5 13.5h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
      ),
      title: "Employers",
      body: "Verify submitted credentials against their recorded certificate fingerprints before making hiring decisions. Cross-reference a candidate's certificate against the institutional blockchain record.",
      detail: "Hiring and credential verification",
    },
    {
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 3L4 7v5c0 4.5 3.5 8.2 8 9 4.5-.8 8-4.5 8-9V7l-8-4z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
          <path d="M9 12l2 2 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      ),
      title: "Certification Bodies",
      body: "Provide a reliable integrity reference for issued credentials. Professional and industry certification authorities can maintain an auditable registry of issued certificate fingerprints.",
      detail: "Professional certification registry",
    },
  ] as const;

  return (
    <section
      id="use-cases"
      aria-labelledby="use-cases-heading"
      className="landing-section landing-section--secondary"
    >
      <div className="landing-container">
        <div className="lp-section-header">
          <p className="lp-eyebrow">Use Cases</p>
          <h2 id="use-cases-heading" className="lp-heading">
            A reliable integrity reference for every credential.
          </h2>
        </div>

        <div className="uc-cases">
          {cases.map((c) => (
            <article key={c.title} className="uc-case">
              <div className="uc-case__icon">{c.icon}</div>
              <div className="uc-case__content">
                <h3 className="uc-case__title">{c.title}</h3>
                <p className="uc-case__body">{c.body}</p>
                <p className="uc-case__detail">{c.detail}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
