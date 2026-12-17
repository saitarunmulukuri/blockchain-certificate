/**
 * certificate3d.ts
 *
 * Types for the unified, premium 3D Certificate experience across CertVerify.
 */

export type Certificate3DPhase =
  | "idle"              // Waiting for document selection
  | "selected"          // Document selected, entering scene
  | "presenting"        // Settled into readable 3D perspective
  | "reading"           // File bytes reading
  | "hashing"           // SHA-256 computation
  | "blockchainPending" // Submitting / awaiting ledger confirmation
  | "valid"             // Verification: Valid active on-chain record
  | "tampered"          // Verification: Cryptographic hash mismatch
  | "revoked"           // Verification: Registered but revoked on-chain
  | "not_found"         // Verification: No record on-chain
  | "notFound"          // Alias for not_found
  | "registered"        // Registration: Confirmed on blockchain
  | "error";            // Processing failure / network error

export type Certificate3DMode = "hero" | "presentation" | "compact" | "interactive";

export type Certificate3DSize = "sm" | "md" | "lg" | "responsive";

export interface Certificate3DData {
  certificateId: string;
  recipientName?: string | null;
  issuerName?: string | null;
  institutionName?: string | null;
  programName?: string | null;
  issueDate?: string | null;
  sha256Hash?: string | null;
  txHash?: string | null;
  blockNumber?: number | null;
}

export interface Certificate3DProps {
  data?: Partial<Certificate3DData>;
  phase?: Certificate3DPhase;
  mode?: Certificate3DMode;
  size?: Certificate3DSize;
  interactive?: boolean;
  showHash?: boolean;
  stageLabel?: string;
  className?: string;
  onInspect?: () => void;
}
