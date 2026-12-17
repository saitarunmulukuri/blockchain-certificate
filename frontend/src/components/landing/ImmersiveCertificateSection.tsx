/**
 * ImmersiveCertificateSection — "Proof, not promises."
 *
 * Visual focal point featuring the premium 3D certificate with
 * subtle SHA-256 and blockchain ledger context.
 */
import { Hash, ShieldCheck, Database } from "lucide-react";
import { Certificate3D } from "@/components/certificate/Certificate3D";

export function ImmersiveCertificateSection() {
  return (
    <section
      id="certificate-demo"
      aria-labelledby="certificate-demo-heading"
      className="landing-section landing-section--secondary overflow-hidden py-16 lg:py-24"
    >
      <div className="landing-container">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          {/* Left Column: Heading & Explanation */}
          <div className="lg:col-span-5 space-y-6">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#007EA7]/10 text-[#007EA7] text-xs font-semibold">
              <ShieldCheck className="size-3.5" />
              <span>Immutable Document Integrity</span>
            </div>

            <h2 id="certificate-demo-heading" className="text-3xl sm:text-4xl font-bold tracking-tight text-[#040F25] leading-tight">
              A certificate should be more than a document. It should have verifiable proof.
            </h2>

            <p className="text-base text-slate-600 leading-relaxed">
              CertVerify separates the physical document from the trusted integrity record. The certificate stays with the student and institution off-chain, while the cryptographic fingerprint is anchored directly to the Ethereum blockchain.
            </p>

            <div className="space-y-3 pt-2">
              <div className="flex items-start gap-3 p-3 rounded-lg border border-[#E2E8F0] bg-white">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-[#007EA7]/10 text-[#007EA7]">
                  <Hash className="size-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[#040F25]">SHA-256 Deterministic Fingerprint</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Any modification to a single character in the document completely alters this cryptographic digest.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-lg border border-[#E2E8F0] bg-white">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-emerald-600">
                  <Database className="size-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[#040F25]">Decentralized Smart Contract Ledger</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Immutable registry records cannot be altered, forged, or quietly backdated by unauthorized parties.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Premium 3D Certificate Hero Visual */}
          <div className="lg:col-span-7 flex flex-col items-center justify-center">
            <div className="w-full max-w-lg">
              <Certificate3D
                size="responsive"
                mode="presentation"
                phase="presenting"
                interactive={true}
                showHash={true}
                data={{
                  certificateId: "CERT-2026-ENG-8492",
                  recipientName: "Dr. Alexander Wright",
                  issuerName: "CertVerify Academic Authority",
                  institutionName: "CertVerify Institute of Technology",
                  programName: "Advanced Cryptographic Engineering",
                  issueDate: "September 2026",
                  sha256Hash: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
                }}
              />
            </div>

            {/* Subtle contextual metadata caption */}
            <div className="mt-4 flex items-center gap-4 text-xs text-slate-500 bg-white/80 border border-[#E2E8F0] rounded-full px-4 py-1.5 shadow-sm">
              <span className="flex items-center gap-1.5 font-mono text-[11px]">
                <span className="size-2 rounded-full bg-emerald-500" />
                Active on Blockchain
              </span>
              <span className="text-slate-300">•</span>
              <span className="font-mono text-[11px] text-slate-600">
                Block #42 · Contract Verified
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
