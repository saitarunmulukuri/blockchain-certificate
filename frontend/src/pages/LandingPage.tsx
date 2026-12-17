/**
 * LandingPage — Public marketing page for CertVerify.
 *
 * Route: /  (public — no authentication required)
 *
 * Structure:
 *  1. LandingNavbar  — sticky, transparent-to-solid on scroll
 *  2. HeroSection
 *  3. ProblemSection
 *  4. VerificationFlowSection
 *  5. SecurityArchitectureSection
 *  6. ImmersiveCertificateSection
 *  7. InteractiveVerificationSection
 *  8. UseCasesSection
 *  9. FinalCTASection
 * 10. LandingFooter
 *
 * This page scrolls as a single continuous experience.
 * Sections alternate between light and dark visual environments to create
 * visual rhythm and depth.
 *
 * No auth context or API calls are made here.
 */
import { LandingNavbar } from "@/components/landing/LandingNavbar";
import { HeroSection } from "@/components/landing/HeroSection";
import { ProblemSection } from "@/components/landing/ProblemSection";
import { VerificationFlowSection } from "@/components/landing/VerificationFlowSection";
import { SecurityArchitectureSection } from "@/components/landing/SecurityArchitectureSection";
import { ImmersiveCertificateSection } from "@/components/landing/ImmersiveCertificateSection";
import { InteractiveVerificationSection } from "@/components/landing/InteractiveVerificationSection";
import { UseCasesSection } from "@/components/landing/UseCasesSection";
import { FinalCTASection } from "@/components/landing/FinalCTASection";
import { LandingFooter } from "@/components/landing/LandingFooter";

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background font-sans antialiased">
      {/* Skip to content — accessibility */}
      <a
        href="#main-landing-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md focus:outline-none focus:ring-2 focus:ring-primary"
      >
        Skip to content
      </a>

      <LandingNavbar />

      {/*
       * Main content — scrollable continuous experience.
       * Storytelling order:
       *  1. HeroSection                     (#FFFFFF)
       *  2. InteractiveVerificationSection   (#F8FAFC — Product Preview)
       *  3. ProblemSection                   (#FFFFFF — Product / Problem)
       *  4. VerificationFlowSection          (#F8FAFC — How It Works)
       *  5. SecurityArchitectureSection      (#FFFFFF — Security Architecture)
       *  6. ImmersiveCertificateSection      (#F8FAFC — Certificate / SHA-256)
       *  7. UseCasesSection                  (#FFFFFF — Use Cases)
       *  8. FinalCTASection                  (#F8FAFC — Final CTA)
       *  9. LandingFooter                    (#FFFFFF — Footer)
       */}
      <main id="main-landing-content" className="flex-1 w-full">
        {/* 1. Hero */}
        <HeroSection />

        {/* 2. Product Preview (moved directly after Hero) */}
        <InteractiveVerificationSection />

        {/* 3. Product / Problem */}
        <ProblemSection />

        {/* 4. How It Works */}
        <VerificationFlowSection />

        {/* 5. Security Architecture */}
        <SecurityArchitectureSection />

        {/* 6. Immersive Certificate / SHA-256 */}
        <ImmersiveCertificateSection />

        {/* 7. Use Cases */}
        <UseCasesSection />

        {/* 8. Final CTA */}
        <FinalCTASection />
      </main>

      <LandingFooter />
    </div>
  );
}

