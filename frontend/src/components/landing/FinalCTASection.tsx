/**
 * FinalCTASection — Closing call-to-action (Light visual system).
 *
 * Section ID: #get-started
 *
 * Background: #F8FAFC (Secondary light background)
 * Heading: #040F25
 * Text: #475569
 * Primary CTA: Verify a Certificate → /login
 */
import { useNavigate } from "react-router-dom";
import { ShieldCheck, ArrowRight } from "lucide-react";

export function FinalCTASection() {
  const navigate = useNavigate();

  return (
    <section
      id="get-started"
      aria-labelledby="cta-heading"
      className="landing-section landing-section--secondary"
    >
      <div className="landing-container">
        <div className="cta-inner">
          {/* Decorative mark */}
          <div className="cta-mark" aria-hidden="true">
            <ShieldCheck className="size-6 text-[#007EA7]" strokeWidth={2} />
          </div>

          <h2 id="cta-heading" className="cta-heading">
            Give every certificate a verifiable record.
          </h2>

          <p className="cta-body">
            Verify certificate integrity using SHA-256 fingerprints and a trusted blockchain record.
          </p>

          <button
            type="button"
            onClick={() => navigate("/login")}
            className="cta-button group"
            aria-label="Verify a certificate — sign in to get started"
          >
            <span>Verify a Certificate</span>
            <ArrowRight className="size-4 ml-1.5 transition-transform group-hover:translate-x-0.5" />
          </button>

          <p className="cta-tech">
            SHA-256 · Blockchain · Tamper Detection
          </p>
        </div>
      </div>
    </section>
  );
}

