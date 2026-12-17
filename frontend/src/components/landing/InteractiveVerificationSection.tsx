/**
 * InteractiveVerificationSection — Product Preview section.
 *
 * Section ID: #verify-demo
 *
 * Features a realistic browser/product interface showcasing the
 * actual CertVerify verification workflow alongside the signature 3D Certificate.
 */
import { useNavigate } from "react-router-dom";
import { ArrowRight, FileCheck, ShieldCheck, Upload } from "lucide-react";
import { Certificate3D } from "@/components/certificate/Certificate3D";

export function InteractiveVerificationSection() {
  const navigate = useNavigate();

  return (
    <section
      id="verify-demo"
      aria-labelledby="verify-demo-heading"
      className="landing-section landing-section--secondary py-16 lg:py-24"
    >
      <div className="landing-container">
        {/* Centered section header */}
        <div className="lp-section-header text-center mx-auto mb-10 lg:mb-12">
          <p className="lp-eyebrow">Product Preview</p>
          <h2 id="verify-demo-heading" className="lp-heading">
            Verify a certificate when it matters.
          </h2>
          <p className="lp-subtext mx-auto">
            Submit a certificate and compare its SHA-256 fingerprint against the
            trusted blockchain record.
          </p>
        </div>

        {/* Large Product Preview Window */}
        <div
          className="ivs-product-window max-w-5xl mx-auto rounded-2xl border border-[#E2E8F0] bg-white shadow-xl overflow-hidden"
          aria-label="Product preview — interactive verification interface"
        >
          {/* Top Browser Bar / Chrome */}
          <div className="ivs-browser-bar flex items-center justify-between px-4 py-3 border-b border-[#E2E8F0] bg-slate-100/80">
            {/* Window control dots */}
            <div className="ivs-browser-dots flex items-center gap-1.5" aria-hidden="true">
              <span className="size-3 rounded-full bg-red-400" />
              <span className="size-3 rounded-full bg-amber-400" />
              <span className="size-3 rounded-full bg-emerald-400" />
            </div>

            {/* URL / Location Bar Mock */}
            <div className="flex items-center gap-1.5 px-4 py-1 rounded-md bg-white border border-[#E2E8F0] text-xs text-slate-600 font-mono" aria-hidden="true">
              <span className="text-slate-400">https://</span>
              <span className="font-semibold text-slate-800">certverify.app</span>
              <span className="text-slate-500">/verify</span>
            </div>

            {/* Live demo indicator tag */}
            <div className="flex items-center gap-1.5 text-xs text-[#007EA7] font-semibold" aria-hidden="true">
              <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Live System</span>
            </div>
          </div>

          {/* Product Interface Body */}
          <div className="p-6 sm:p-8 space-y-6">
            {/* Product Internal Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-lg bg-[#007EA7]/10 text-[#007EA7]" aria-hidden="true">
                  <FileCheck className="size-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#040F25]">Certificate Verification</h3>
                  <p className="text-xs text-slate-500">
                    Verify digital certificate integrity against the on-chain SHA-256 registry
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold self-start sm:self-auto" aria-hidden="true">
                <ShieldCheck className="size-3.5 text-emerald-600" />
                <span>Smart Contract Verified</span>
              </div>
            </div>

            {/* Verification Form Mockup & 3D Certificate Preview Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              {/* Left Column: Form Details */}
              <div className="lg:col-span-6 space-y-4">
                {/* Field 1: Upload Dropzone Mockup */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-700 block">
                    Upload Certificate Document
                  </label>
                  <div
                    onClick={() => navigate("/login")}
                    className="flex flex-col items-center justify-center p-6 rounded-xl border-2 border-dashed border-[#007EA7]/40 bg-[#007EA7]/5 hover:bg-[#007EA7]/10 cursor-pointer transition-colors text-center"
                    role="button"
                    tabIndex={0}
                  >
                    <div className="flex size-10 items-center justify-center rounded-lg bg-white border border-[#E2E8F0] text-[#007EA7] mb-2 shadow-sm">
                      <Upload className="size-5" />
                    </div>
                    <p className="text-xs font-semibold text-[#040F25]">
                      <span className="text-[#007EA7] underline">Select Certificate</span> or drag and drop document
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      PDF, PNG, JPEG, WebP (Max 10 MB)
                    </p>
                  </div>
                </div>

                {/* Field 2: Certificate ID */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-700 block">
                    Certificate Identifier
                  </label>
                  <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] bg-slate-50 font-mono text-xs text-slate-900">
                    <span>CERT-2026-ENG-8492</span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
                      On-Chain
                    </span>
                  </div>
                </div>

                {/* CTA Button */}
                <button
                  type="button"
                  onClick={() => navigate("/login")}
                  className="w-full flex items-center justify-center gap-2 h-10 rounded-lg bg-[#007EA7] text-white text-xs font-semibold hover:bg-[#006687] shadow-sm transition-colors group"
                >
                  <span>Verify on Blockchain</span>
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                </button>
              </div>

              {/* Right Column: Unified 3D Certificate Object */}
              <div className="lg:col-span-6 flex flex-col items-center justify-center">
                <div className="w-full max-w-sm">
                  <Certificate3D
                    size="responsive"
                    mode="interactive"
                    phase="valid"
                    interactive={true}
                    data={{
                      certificateId: "CERT-2026-ENG-8492",
                      recipientName: "Dr. Alexander Wright",
                      programName: "Advanced Cryptographic Engineering",
                      institutionName: "CertVerify Academic Credentialing Authority",
                      sha256Hash: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
                    }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-slate-500 font-medium text-center">
                  Live 3D Certificate with dynamic tilt &amp; tamper detection
                </p>
              </div>
            </div>

            {/* Bottom Supporting Banner */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-[#E2E8F0] text-xs text-slate-500">
              <p>
                Sign in to access authoritative verification, batch registry operations, and blockchain receipts.
              </p>
              <button
                type="button"
                onClick={() => navigate("/login")}
                className="font-semibold text-[#007EA7] hover:underline shrink-0"
              >
                Sign In to Platform →
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
export default InteractiveVerificationSection;
