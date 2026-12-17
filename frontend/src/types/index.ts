// ============================================================
// Core domain types — CNS Project 97
// ============================================================

export type UserRole = "ADMIN" | "ISSUER" | "VERIFIER";

export interface User {
  id: number;
  username: string;
  email: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt?: string;
  certificateCount?: number;
}

export interface CreateUserRequest {
  username: string;
  email?: string | null;
  password: string;
  role: "ISSUER" | "VERIFIER";
}

export interface UpdateUserStatusRequest {
  isActive: boolean;
}

// ── Auth ──────────────────────────────────────────────────

export interface LoginRequest {
  username: string;
  password: string;
}

export interface AuthData {
  token: string;
  user: User;
}

// ── API envelope ─────────────────────────────────────────

export interface ApiSuccess<T> {
  success: true;
  message?: string;
  data: T;
}

export interface ApiError {
  success: false;
  error: {
    message: string;
    code?: string;
    status: number;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

// ── Health ────────────────────────────────────────────────

export interface HealthResponse {
  success: boolean;
  service: string;
  version: string;
  status: string;
  timestamp: string;
}

// ── Certificate ───────────────────────────────────────────

export type VerificationMethod = "BLOCKCHAIN" | "DATABASE";

export type VerificationStatus = "VALID" | "TAMPERED" | "REVOKED" | "NOT_FOUND";

export interface CertificateListItem {
  certificateId: string;
  recipientName?: string | null;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hex: string;
  issuerAddress?: string;
  issuerUserId: number;
  issuerUsername?: string | null;
  txHash?: string;
  blockNumber?: number;
  isRevoked: boolean;
  isOnChain?: boolean;
  chainStatus?: "ACTIVE" | "REVOKED" | "NOT_ON_CURRENT_CHAIN";
  verificationMethod?: VerificationMethod;
  registeredAt: string;
  createdAt: string;
}

export interface CertificateDetail {
  certificateId: string;
  verificationMethod?: VerificationMethod;
  chainStatus?: "ACTIVE" | "REVOKED" | "NOT_ON_CURRENT_CHAIN";
  blockchain: {
    exists: boolean;
    revoked: boolean;
    issuerAddress?: string;
    registeredAt?: string;
  };
  local: {
    recipientName?: string | null;
    issuerUsername?: string | null;
    originalFilename: string;
    mimeType: string;
    fileSizeBytes: number;
    sha256Hex: string;
    txHash?: string;
    blockNumber?: number;
    issuerUserId: number;
    verificationMethod?: VerificationMethod;
    registeredAt: string;
    createdAt: string;
  } | null;
}

export interface RegisterResult {
  certificateId: string;
  recipientName?: string | null;
  sha256Hex: string;
  txHash?: string;
  blockNumber?: number;
  issuerAddress?: string;
  issuerUserId: number;
  issuerUsername?: string | null;
  verificationMethod?: VerificationMethod;
  registeredAt: string;
  file: {
    originalFilename: string;
    storedFilename: string;
    mimeType: string;
    fileSizeBytes: number;
  };
}

export interface VerifyResult {
  certificateId: string;
  status: VerificationStatus;
  hashMatches: boolean;
  revoked: boolean;
  exists: boolean;
  submittedHash: string;
  verificationMethod?: VerificationMethod;
  trustedRecord?: string;
  verificationSource?: string;
  issuerAddress?: string;
  registeredAt?: string;
}

export interface RevokeResult {
  certificateId: string;
  txHash?: string;
  blockNumber?: number;
  revokedAt: string;
  verificationMethod?: VerificationMethod;
}

export interface CertificateListData {
  certificates: CertificateListItem[];
  total: number;
  limit: number;
  offset: number;
}

// ── Activity & Verification Logs ──────────────────────────

export type ActivityType = "REGISTRATION" | "REVOCATION" | "VERIFICATION";

export interface ActivityItem {
  id: string;
  type: ActivityType;
  timestamp: string;
  certificateId: string;
  description: string;
  outcome?: VerificationStatus | "ERROR";
  user?: {
    id: number;
    username: string;
    role?: UserRole;
  } | null;
  txHash?: string;
  blockNumber?: number;
  verificationMethod?: VerificationMethod;
}

export interface VerificationLogItem {
  id: number;
  certificateId: string;
  outcome: VerificationStatus | "ERROR";
  submittedHash: string;
  requestedByUserId: number | null;
  requestIp: string | null;
  createdAt: string;
  recipientName?: string | null;
  issuerUsername?: string | null;
  verificationMethod?: VerificationMethod;
}

// ── Dashboard Statistics ──────────────────────────────────

export interface DashboardStats {
  totalRegistered: number;
  active: number;
  revoked: number;
  totalIssuers: number;
  totalVerifiers: number;
  totalVerifications: number;
  blockchainConnected: boolean;
  contractAddress?: string;
  methods?: {
    blockchain: number;
    database: number;
  };
  userMetrics?: {
    myTotal?: number;
    myActive?: number;
    myRevoked?: number;
    myVerifications?: number;
  };
}
