/**
 * Certificate3D.tsx
 *
 * Production CSS 3D Certificate Component for CertVerify.
 * Single source of truth for the physical certificate visual experience.
 *
 * Key features:
 *  - Pure CSS 3D transforms (preserve-3d, perspective, translateZ, paper thickness edge layers)
 *  - Interpolated pointer-follow tilt via requestAnimationFrame — zero React re-renders on movement
 *  - State-aware lerp speeds: faster entry, active tracking, slower weighted exit
 *  - Parallax depth layers: header/body/seal/specular at different translateZ levels
 *  - Hover lift: certificate moves forward and scales slightly on pointer enter
 *  - Click inspection: controlled 700ms rotation arc on scene background click
 *  - State micro-animations: tampered shake (once on entry), valid/registered settle
 *  - Dynamic shadow offset: tracks opposite to tilt direction
 *  - Cursor-based specular: primary + sharp glint layer
 *  - Clean multi-tier soft ground shadow
 *  - Touch-safe: pointer tilt deactivated on touch to prevent interfering with scrolling
 *  - Accessibility: prefers-reduced-motion fully supported
 */
import { useRef, useEffect, useCallback, useMemo } from "react";
import { Loader2, ShieldCheck, ShieldAlert, ShieldOff, FileQuestion, Check } from "lucide-react";
import { cn, truncateHex } from "@/lib/utils";
import type { Certificate3DProps, Certificate3DData } from "@/types/certificate3d";
import "./Certificate3D.css";

// ── Default Demonstration Data ────────────────────────────────
const DEFAULT_DEMO_DATA: Certificate3DData = {
  certificateId: "CERT-2026-ENG-8492",
  recipientName: "Dr. Alexander Wright",
  issuerName: "CertVerify Institute of Technology",
  institutionName: "CertVerify Academic Credentialing Authority",
  programName: "Advanced Cryptographic Engineering",
  issueDate: "September 2026",
  sha256Hash: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
};

// ── Pointer Tilt Configuration ────────────────────────────────
const MAX_TILT_X = 9.0;   // degrees — increased from 5
const MAX_TILT_Y = 12.0;  // degrees — increased from 7

// State-aware lerp factors
const LERP_ENTRY  = 0.12;  // snappy on pointer enter
const LERP_ACTIVE = 0.09;  // smooth active tracking
const LERP_EXIT   = 0.055; // weighted, slow return to rest

// State-specific tilt scale factors (applied as multiplier to MAX_TILT_*)
const STATE_TILT_SCALE: Record<string, number> = {
  blockchainPending: 0.28, // almost front-facing during ledger check
  reading:           0.6,
  hashing:           0.5,
  error:             0.4,
};

export function Certificate3D({
  data,
  phase = "idle",
  size = "responsive",
  interactive = true,
  showHash = true,
  stageLabel,
  className,
  onInspect,
}: Certificate3DProps) {
  const sceneRef  = useRef<HTMLDivElement>(null);
  const cardRef   = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const rafRef    = useRef<number>(0);

  // Interpolation state: rx, ry = tilt angles; hx, hy = specular %; nx, ny = normalized -1..+1
  const targetRef  = useRef({ rx: 0, ry: 0, hx: 30, hy: 25, nx: 0, ny: 0 });
  const currentRef = useRef({ rx: 0, ry: 0, hx: 30, hy: 25, nx: 0, ny: 0 });
  const lerpRef    = useRef(LERP_ACTIVE);

  // Interaction state refs
  const isHoveredRef    = useRef(false);
  const isLoopingRef    = useRef(false);
  const isInspectingRef = useRef(false);
  const prevPhaseRef    = useRef(phase);

  // Prefers-reduced-motion
  const prefersReducedMotion = useRef(
    typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  // Merge provided data with sensible fallbacks without injecting fake names into real flows
  const cert = useMemo<Certificate3DData>(() => {
    if (!data || Object.keys(data).length === 0) {
      return DEFAULT_DEMO_DATA;
    }
    return {
      certificateId: data.certificateId || "CERT-PENDING",
      recipientName:
        data.recipientName ??
        (data.certificateId ? "Verified Recipient" : DEFAULT_DEMO_DATA.recipientName),
      issuerName:
        data.issuerName ||
        (data.certificateId ? "Accredited Issuing Authority" : DEFAULT_DEMO_DATA.issuerName),
      institutionName:
        data.institutionName ||
        data.issuerName ||
        "CertVerify Cryptographic Registry",
      programName:
        data.programName || "Cryptographically Verified Credential",
      issueDate: data.issueDate || "Active",
      sha256Hash: data.sha256Hash ?? null,
      txHash: data.txHash || null,
      blockNumber: data.blockNumber || null,
    };
  }, [data]);

  // ── rAF tick loop — zero React re-renders on pointer movement ──
  const tick = useCallback(() => {
    const cur = currentRef.current;
    const tgt = targetRef.current;
    const lf  = lerpRef.current;

    cur.rx += (tgt.rx - cur.rx) * lf;
    cur.ry += (tgt.ry - cur.ry) * lf;
    cur.hx += (tgt.hx - cur.hx) * lf;
    cur.hy += (tgt.hy - cur.hy) * lf;
    cur.nx += (tgt.nx - cur.nx) * lf;
    cur.ny += (tgt.ny - cur.ny) * lf;

    const settled =
      Math.abs(tgt.rx - cur.rx) < 0.004 &&
      Math.abs(tgt.ry - cur.ry) < 0.004 &&
      Math.abs(tgt.hx - cur.hx) < 0.04  &&
      Math.abs(tgt.hy - cur.hy) < 0.04  &&
      Math.abs(tgt.nx - cur.nx) < 0.004 &&
      Math.abs(tgt.ny - cur.ny) < 0.004;

    if (cardRef.current && !prefersReducedMotion.current) {
      const c = cardRef.current;
      c.style.setProperty("--ptr-rx", `${cur.rx.toFixed(3)}deg`);
      c.style.setProperty("--ptr-ry", `${cur.ry.toFixed(3)}deg`);
      c.style.setProperty("--ptr-hx", `${cur.hx.toFixed(1)}%`);
      c.style.setProperty("--ptr-hy", `${cur.hy.toFixed(1)}%`);
      c.style.setProperty("--ptr-nx", `${cur.nx.toFixed(4)}`);
      c.style.setProperty("--ptr-ny", `${cur.ny.toFixed(4)}`);
    }

    // Dynamic shadow offset — opposite direction to tilt
    if (shadowRef.current && !prefersReducedMotion.current) {
      const sx = (-cur.nx * 10).toFixed(1);
      const sy = (-cur.ny *  5).toFixed(1);
      shadowRef.current.style.setProperty("--shadow-x", `${sx}px`);
      shadowRef.current.style.setProperty("--shadow-y", `${sy}px`);
    }

    if (settled) {
      cur.rx = tgt.rx; cur.ry = tgt.ry;
      cur.hx = tgt.hx; cur.hy = tgt.hy;
      cur.nx = tgt.nx; cur.ny = tgt.ny;
      isLoopingRef.current = false;
      return;
    }

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const startLoop = useCallback(() => {
    if (isLoopingRef.current || prefersReducedMotion.current) return;
    isLoopingRef.current = true;
    rafRef.current = requestAnimationFrame(tick);
  }, [tick]);

  // ── State-aware tilt scale ────────────────────────────────────
  const getTiltScale = useCallback((p: string) => {
    return STATE_TILT_SCALE[p] ?? 1.0;
  }, []);

  // ── Pointer tracking ──────────────────────────────────────────
  const onPointerMove = useCallback(
    (e: PointerEvent) => {
      if (!interactive || prefersReducedMotion.current) return;
      if (e.pointerType === "touch") return;

      const scene = sceneRef.current;
      if (!scene) return;
      const rect = scene.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      // Normalized coordinates [-1, +1]
      const nx = ((e.clientX - rect.left) / rect.width)  * 2 - 1;
      const ny = ((e.clientY - rect.top)  / rect.height) * 2 - 1;

      const scale = getTiltScale(phase);
      targetRef.current = {
        rx: -ny * MAX_TILT_X * scale,
        ry:  nx * MAX_TILT_Y * scale,
        hx: Math.max(8, Math.min(92, 50 + nx * 38)),
        hy: Math.max(8, Math.min(92, 50 + ny * 38)),
        nx,
        ny,
      };

      startLoop();
    },
    [interactive, phase, getTiltScale, startLoop]
  );

  const onPointerEnter = useCallback(
    (e: PointerEvent) => {
      if (!interactive || prefersReducedMotion.current) return;
      if (e.pointerType === "touch") return;

      isHoveredRef.current = true;
      lerpRef.current = LERP_ENTRY;

      // Lift: set CSS var on card
      if (cardRef.current) {
        cardRef.current.style.setProperty("--ptr-lift", "1");
      }
      // Deepen shadow on hover
      if (shadowRef.current) {
        shadowRef.current.style.setProperty("--shadow-hover", "1");
      }

      // After initial snap, switch to active tracking lerp
      setTimeout(() => {
        lerpRef.current = LERP_ACTIVE;
      }, 180);
    },
    [interactive]
  );

  const onPointerLeave = useCallback(() => {
    isHoveredRef.current = false;
    lerpRef.current = LERP_EXIT;

    targetRef.current = { rx: 0, ry: 0, hx: 30, hy: 25, nx: 0, ny: 0 };

    // Remove lift
    if (cardRef.current) {
      cardRef.current.style.setProperty("--ptr-lift", "0");
    }
    // Restore shadow
    if (shadowRef.current) {
      shadowRef.current.style.setProperty("--shadow-hover", "0");
      shadowRef.current.style.setProperty("--shadow-x", "0px");
      shadowRef.current.style.setProperty("--shadow-y", "0px");
    }

    // After exit settles, switch back to normal lerp
    setTimeout(() => {
      lerpRef.current = LERP_ACTIVE;
    }, 600);

    startLoop();
  }, [startLoop]);

  // ── Click inspection — only fires on scene background ────────
  const onPointerDown = useCallback(
    (e: PointerEvent) => {
      if (!interactive || prefersReducedMotion.current) return;
      if (e.pointerType === "touch") return;
      // Only trigger if the direct target is the scene or card (not a child control)
      if (
        e.target !== sceneRef.current &&
        e.target !== cardRef.current
      ) return;
      if (isInspectingRef.current) return;
      // Skip on processing states to avoid distraction
      if (
        phase === "reading" ||
        phase === "hashing" ||
        phase === "blockchainPending"
      ) return;

      isInspectingRef.current = true;
      const card = cardRef.current;
      if (!card) return;

      card.classList.add("cert3d-card--inspecting");
      onInspect?.();

      setTimeout(() => {
        card.classList.remove("cert3d-card--inspecting");
        isInspectingRef.current = false;
      }, 750);
    },
    [interactive, phase, onInspect]
  );

  // ── Effect: event listeners ───────────────────────────────────
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    scene.addEventListener("pointermove",  onPointerMove,  { passive: true });
    scene.addEventListener("pointerenter", onPointerEnter, { passive: true });
    scene.addEventListener("pointerleave", onPointerLeave, { passive: true });
    scene.addEventListener("pointerdown",  onPointerDown,  { passive: true });

    startLoop();

    return () => {
      scene.removeEventListener("pointermove",  onPointerMove);
      scene.removeEventListener("pointerenter", onPointerEnter);
      scene.removeEventListener("pointerleave", onPointerLeave);
      scene.removeEventListener("pointerdown",  onPointerDown);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      isLoopingRef.current = false;
    };
  }, [onPointerMove, onPointerEnter, onPointerLeave, onPointerDown, startLoop]);

  // ── Effect: state-change micro-animations ────────────────────
  useEffect(() => {
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = phase;

    if (prefersReducedMotion.current) return;
    const card = cardRef.current;
    if (!card) return;

    // Tampered → brief controlled shake (once on entry)
    if (phase === "tampered" && prev !== "tampered") {
      card.classList.add("cert3d-card--shake");
      setTimeout(() => card.classList.remove("cert3d-card--shake"), 500);
    }

    // Valid / Registered → forward settle dip
    if (
      (phase === "valid" || phase === "registered") &&
      prev !== "valid" && prev !== "registered"
    ) {
      card.classList.add("cert3d-card--settle");
      setTimeout(() => card.classList.remove("cert3d-card--settle"), 700);
    }

    // Revoked → subtle backward tilt acknowledgment
    if (phase === "revoked" && prev !== "revoked") {
      card.classList.add("cert3d-card--revoke-settle");
      setTimeout(() => card.classList.remove("cert3d-card--revoke-settle"), 600);
    }
  }, [phase]);

  // ── Derived state ─────────────────────────────────────────────
  const isProcessing =
    phase === "reading" || phase === "hashing" || phase === "blockchainPending";
  const isFloating = phase === "idle" || phase === "presenting";

  const stateModifierClass =
    phase === "valid"
      ? "cert3d--valid"
      : phase === "registered"
      ? "cert3d--registered"
      : phase === "tampered"
      ? "cert3d--tampered"
      : phase === "revoked"
      ? "cert3d--revoked"
      : phase === "not_found" || phase === "notFound"
      ? "cert3d--not_found"
      : phase === "error"
      ? "cert3d--error"
      : isProcessing
      ? "cert3d--processing"
      : "";

  const activeStageLabel =
    stageLabel ||
    (phase === "reading"
      ? "Reading certificate document"
      : phase === "hashing"
      ? "Generating SHA-256 fingerprint"
      : phase === "blockchainPending"
      ? "Checking blockchain record"
      : undefined);

  return (
    <div
      ref={sceneRef}
      className={cn(
        "cert3d-scene",
        size === "sm"         && "cert3d-scene--sm",
        size === "md"         && "cert3d-scene--md",
        size === "lg"         && "cert3d-scene--lg",
        size === "responsive" && "cert3d-scene--responsive",
        stateModifierClass,
        className
      )}
      aria-label={`3D Certificate visual: ${cert.certificateId}`}
    >
      {/* ── Soft Ground Contact Shadow ───────────────────────── */}
      <div
        ref={shadowRef}
        className="cert3d-ground-shadow"
        aria-hidden="true"
        style={{
          "--shadow-x":     "0px",
          "--shadow-y":     "0px",
          "--shadow-hover": "0",
        } as React.CSSProperties}
      />
      <div className="cert3d-ambient-glow" aria-hidden="true" />

      {/* ── 3D Card Object ──────────────────────────────────── */}
      <div
        ref={cardRef}
        className={cn(
          "cert3d-card",
          isFloating && !prefersReducedMotion.current && "cert3d-card--floating",
          !isFloating && "cert3d-card--presenting"
        )}
        style={{
          "--ptr-rx":   "0deg",
          "--ptr-ry":   "0deg",
          "--ptr-hx":   "30%",
          "--ptr-hy":   "25%",
          "--ptr-nx":   "0",
          "--ptr-ny":   "0",
          "--ptr-lift": "0",
        } as React.CSSProperties}
      >
        {/* ── Back Face ───────────────────────────────────────── */}
        <div className="cert3d-back-surface" aria-hidden="true" />

        {/* ── Physical Edge Depth Layers ──────────────────────── */}
        <div className="cert3d-edge-layer cert3d-edge-layer--right"  aria-hidden="true" />
        <div className="cert3d-edge-layer cert3d-edge-layer--bottom" aria-hidden="true" />
        <div className="cert3d-edge-layer cert3d-edge-layer--left"   aria-hidden="true" />
        <div className="cert3d-edge-layer cert3d-edge-layer--top"    aria-hidden="true" />

        {/* ── Processing Scanning Line ─────────────────────────── */}
        {isProcessing && <div className="cert3d-scan-bar" aria-hidden="true" />}

        {/* ── Processing Stage Badge ───────────────────────────── */}
        {isProcessing && activeStageLabel && (
          <div className="cert3d-stage-pill" role="status" aria-live="polite">
            <Loader2 className="size-3 animate-spin text-[#007EA7]" />
            <span>{activeStageLabel}</span>
          </div>
        )}

        {/* ── Certificate Front Surface ─────────────────────────── */}
        <div className="cert3d-front-surface">
          {/* Fine Inner Security Border */}
          <div className="cert3d-inner-border" aria-hidden="true" />

          {/* Primary Specular Sheen */}
          <div className="cert3d-specular-highlight" aria-hidden="true" />

          {/* Sharp Specular Glint — appears on hover */}
          <div className="cert3d-specular-glint" aria-hidden="true" />

          {/* Header — elevated z layer */}
          <div className="cert3d-header cert3d-layer--header">
            <div className="cert3d-brand-mark">
              <div className="cert3d-brand-emblem">
                <span>✦</span>
              </div>
              <div>
                <span className="cert3d-brand-name">CertVerify</span>
                <span className="text-[7px] text-slate-400 block -mt-0.5">
                  Blockchain Ledger Registry
                </span>
              </div>
            </div>

            <div className="text-right">
              <span className="cert3d-doc-title">Certificate of Verification</span>
              <span className="text-[7px] text-slate-400 block font-mono">
                {cert.certificateId}
              </span>
            </div>
          </div>

          {/* Body — deeper parallax layer */}
          <div className="cert3d-body cert3d-layer--body">
            <span className="cert3d-certifies">This official credential certifies that</span>
            <span className="cert3d-recipient">
              {cert.recipientName || "Registered Recipient"}
            </span>
            <span className="cert3d-certifies">has fulfilled all requirements for</span>
            <span className="cert3d-program">
              {cert.programName || "Verified Program Credential"}
            </span>
            <span className="cert3d-institution">
              {cert.institutionName || cert.issuerName || "Authorized CertVerify Authority"}
            </span>
          </div>

          {/* Footer Metadata & Seal */}
          <div className="cert3d-footer cert3d-layer--footer">
            <div className="cert3d-meta-col">
              <span className="cert3d-meta-label">Identifier</span>
              <span className="cert3d-meta-val">{cert.certificateId}</span>
            </div>

            <div className="cert3d-meta-col">
              <span className="cert3d-meta-label">Issued / Registered</span>
              <span className="cert3d-meta-val">{cert.issueDate || "Active"}</span>
            </div>

            {showHash && (
              <div className={cn(
                "cert3d-meta-col",
                (phase === "hashing" || phase === "reading") && "cert3d-meta-col--active"
              )}>
                <span className="cert3d-meta-label">SHA-256 Digest</span>
                <span className="cert3d-meta-val" title={cert.sha256Hash || undefined}>
                  {cert.sha256Hash
                    ? truncateHex(cert.sha256Hash, 6, 4)
                    : isProcessing
                    ? "Computing…"
                    : "Not Calculated"}
                </span>
              </div>
            )}

            {/* Embossed Concentric Security Seal — highest z */}
            <div className="cert3d-seal-container cert3d-layer--seal" aria-hidden="true">
              <div className="cert3d-seal-ring" />
              <div className="cert3d-seal-core">
                {phase === "valid" || phase === "registered" ? (
                  <Check className="size-3 text-white stroke-[3]" />
                ) : phase === "tampered" ? (
                  <ShieldAlert className="size-3 text-white" />
                ) : phase === "revoked" ? (
                  <ShieldOff className="size-3 text-white" />
                ) : phase === "not_found" || phase === "notFound" ? (
                  <FileQuestion className="size-3 text-white" />
                ) : phase === "error" ? (
                  <ShieldAlert className="size-3 text-white" />
                ) : (
                  <ShieldCheck className="size-3 text-white" />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
export default Certificate3D;
