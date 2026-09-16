/**
 * blockchainService.ts
 *
 * ethers.js v6 CertificateRegistry service foundation.
 *
 * Provides an initialized ethers.js provider and a bound Contract instance
 * for the deployed CertificateRegistry smart contract.
 *
 * Design decisions for Stage B:
 * ──────────────────────────────────────────────────────────────────────
 * Read operations (verifyCertificate) — need only a Provider (no signer).
 * Write operations (registerCertificate, revokeCertificate) — need a
 *   Signer that holds the contract owner's private key.
 *
 * In Stage B, we do NOT implement the write API endpoints, so a full
 * signer is NOT required yet.  The service initialises with a read-only
 * provider and exposes:
 *   - getProvider()   — JsonRpcProvider connected to the Hardhat node
 *   - getContract()   — read-only Contract (no signer)
 *   - getOwnerContract() — signer-backed Contract for write ops (Stage C+)
 *
 * The owner private key is intentionally NOT hard-coded.  For local
 * development, Hardhat exposes deterministic accounts; the key is
 * provided via environment configuration in Stage C when write endpoints
 * are implemented.
 *
 * No MetaMask. No public blockchain. No wallet UI.
 * ──────────────────────────────────────────────────────────────────────
 */

import { JsonRpcProvider, Contract, Wallet, TransactionReceipt, Log } from "ethers";
import { BLOCKCHAIN_RPC_URL, getOwnerPrivateKey } from "../../config/env.js";
import { loadContractArtifact, ContractArtifact } from "./artifactLoader.js";

// ---------------------------------------------------------------------------
// Module state (initialized once at startup)
// ---------------------------------------------------------------------------

let _provider: JsonRpcProvider | null = null;
let _contract: Contract | null = null;
let _artifact: ContractArtifact | null = null;

// ---------------------------------------------------------------------------
// Initialization
// ---------------------------------------------------------------------------

/**
 * Initialize the blockchain service.
 *
 * - Loads the deployment artifact (address + ABI from disk)
 * - Creates a JsonRpcProvider connected to the configured RPC URL
 * - Instantiates a read-only Contract
 *
 * This is a synchronous initialization — ethers.js JsonRpcProvider
 * does not require an async constructor.  Actual network calls happen
 * lazily when methods are invoked.
 *
 * @throws If the deployment artifact cannot be loaded
 */
export function initializeBlockchainService(): void {
  _artifact = loadContractArtifact();

  _provider = new JsonRpcProvider(BLOCKCHAIN_RPC_URL);

  // Read-only contract instance (no signer)
  _contract = new Contract(_artifact.address, _artifact.abi, _provider);

  console.log(
    `[blockchain] CertificateRegistry loaded at ${_artifact.address} (chain ${_artifact.chainId})`
  );
  console.log(`[blockchain] Provider: ${BLOCKCHAIN_RPC_URL}`);
}

// ---------------------------------------------------------------------------
// Accessors
// ---------------------------------------------------------------------------

/**
 * Return the ethers.js JsonRpcProvider.
 * @throws If initializeBlockchainService() has not been called
 */
export function getProvider(): JsonRpcProvider {
  if (!_provider) {
    throw new Error(
      "BlockchainService not initialized. Call initializeBlockchainService() first."
    );
  }
  return _provider;
}

/**
 * Return a read-only Contract instance.
 * Suitable for verifyCertificate (view function — no gas, no signer).
 * @throws If initializeBlockchainService() has not been called
 */
export function getContract(): Contract {
  if (!_contract) {
    throw new Error(
      "BlockchainService not initialized. Call initializeBlockchainService() first."
    );
  }
  return _contract;
}

/**
 * Return a signer-backed Contract instance for write operations.
 *
 * STAGE C+ ONLY.
 * The private key is loaded from the OWNER_PRIVATE_KEY environment
 * variable.  This variable is intentionally absent from Stage B because
 * write endpoints are not yet implemented.
 *
 * For local Hardhat development, set OWNER_PRIVATE_KEY to the private
 * key of Account #0 (the contract deployer / owner).
 *
 * @throws If OWNER_PRIVATE_KEY is not set or service is not initialized
 */
export function getOwnerContract(): Contract {
  if (!_provider || !_artifact) {
    throw new Error(
      "BlockchainService not initialized. Call initializeBlockchainService() first."
    );
  }

  const ownerPrivateKey = getOwnerPrivateKey();

  if (!ownerPrivateKey) {
    throw new Error(
      "[blockchain] OWNER_PRIVATE_KEY environment variable is not set.\n" +
        "  For local development, set it to Hardhat Account #0 private key.\n" +
        "  This is required for registerCertificate and revokeCertificate."
    );
  }

  // Create a fresh provider for the signer to avoid stale nonce caching
  // on the shared read-only _provider instance.
  const signerProvider = new JsonRpcProvider(BLOCKCHAIN_RPC_URL);
  const signer = new Wallet(ownerPrivateKey, signerProvider);
  return new Contract(_artifact.address, _artifact.abi, signer);
}

/**
 * Return the loaded deployment artifact (address, chainId, etc.)
 * @throws If initializeBlockchainService() has not been called
 */
export function getContractArtifact(): ContractArtifact {
  if (!_artifact) {
    throw new Error(
      "BlockchainService not initialized. Call initializeBlockchainService() first."
    );
  }
  return _artifact;
}

// ---------------------------------------------------------------------------
// Connectivity check
// ---------------------------------------------------------------------------

/**
 * Validate that the provider can reach the blockchain node and that the
 * contract address is deployed at the expected chain.
 *
 * Checks:
 *  1. Provider can retrieve the latest block number
 *  2. Reported chain ID matches the deployment record
 *  3. The contract address has deployed code (not zero / empty)
 *
 * @returns Diagnostic object (never throws — returns error details instead)
 */
export async function checkBlockchainConnectivity(): Promise<{
  connected: boolean;
  blockNumber?: number;
  chainId?: number;
  contractCodePresent?: boolean;
  error?: string;
}> {
  try {
    const provider = getProvider();
    const artifact = getContractArtifact();

    const blockNumber = Number(await provider.getBlockNumber());
    const network = await provider.getNetwork();
    const chainId = Number(network.chainId);

    const code = await provider.getCode(artifact.address);
    const contractCodePresent = code !== "0x" && code.length > 2;

    if (chainId !== artifact.chainId) {
      return {
        connected: true,
        blockNumber,
        chainId,
        contractCodePresent,
        error: `Chain ID mismatch: expected ${artifact.chainId}, got ${chainId}`,
      };
    }

    return { connected: true, blockNumber, chainId, contractCodePresent };
  } catch (err) {
    return { connected: false, error: String(err) };
  }
}

// ---------------------------------------------------------------------------
// Write operations (Stage C)
// ---------------------------------------------------------------------------

/** Result returned by a successful on-chain registration */
export interface OnChainRegistrationResult {
  txHash: string;
  blockNumber: number;
  issuerAddress: string;
  /** Unix timestamp (seconds) from the CertificateRegistered event */
  registeredAt: number;
}

/**
 * Register a certificate on the CertificateRegistry smart contract.
 *
 * Requires OWNER_PRIVATE_KEY to be configured — the contract is
 * Ownable and only the owner may register certificates.
 *
 * @param certificateId   - Unique string identifier for the certificate
 * @param certificateHash - SHA-256 digest as a 0x-prefixed hex string (bytes32)
 * @returns Promise resolving to on-chain registration details
 * @throws If the transaction reverts, the signer is wrong, or the node is down
 */
export async function registerOnChain(
  certificateId: string,
  certificateHash: string
): Promise<OnChainRegistrationResult> {
  const contract = getOwnerContract(); // throws if OWNER_PRIVATE_KEY missing
  const artifact = getContractArtifact();

  let receipt: TransactionReceipt | null;

  try {
    // Fetch the current on-chain nonce explicitly to bypass ethers.js internal
    // nonce caching, which can get stale when multiple transactions are submitted
    // sequentially through different provider instances.
    const signer = contract.runner as import("ethers").Signer;
    const signerAddress = await signer.getAddress();
    const signerProvider = signer.provider!;
    const nonce = await signerProvider.getTransactionCount(signerAddress, "latest");

    // Submit the transaction with explicit nonce
    const tx = await contract.registerCertificate(certificateId, certificateHash, { nonce });

    // Wait for 1 confirmation (block mined)
    receipt = await tx.wait(1) as TransactionReceipt | null;
  } catch (err: unknown) {
    // Translate ethers.js error into a clean application error
    const message = extractRevertReason(err) ?? String(err);
    throw new Error(`[blockchain] registerCertificate failed: ${message}`);
  }

  if (!receipt) {
    throw new Error(
      "[blockchain] Transaction submitted but receipt was null — the node may have dropped it."
    );
  }

  // Parse the CertificateRegistered event to get issuer + registeredAt
  let issuerAddress = artifact.deployer; // fallback if event parse fails
  let registeredAt = Math.floor(Date.now() / 1000); // fallback: current time

  try {
    const iface = contract.interface;
    for (const log of receipt.logs as Log[]) {
      try {
        const parsed = iface.parseLog({ topics: [...log.topics], data: log.data });
        if (parsed && parsed.name === "CertificateRegistered") {
          issuerAddress = parsed.args[2] as string; // issuer (3rd indexed arg)
          registeredAt = Number(parsed.args[3]);    // registeredAt (4th arg)
          break;
        }
      } catch {
        // Log couldn't be parsed — skip (may be from another contract)
      }
    }
  } catch {
    // Event parsing failed — use fallbacks (non-fatal)
  }

  return {
    txHash: receipt.hash,
    blockNumber: receipt.blockNumber,
    issuerAddress,
    registeredAt,
  };
}

/**
 * Extract a human-readable revert reason from an ethers.js error.
 * Returns null if no reason can be parsed.
 */
function extractRevertReason(err: unknown): string | null {
  if (err && typeof err === "object") {
    // ethers v6 wraps revert data in err.reason or err.shortMessage
    const e = err as Record<string, unknown>;
    if (typeof e["reason"] === "string") return e["reason"];
    if (typeof e["shortMessage"] === "string") return e["shortMessage"];
    if (typeof e["message"] === "string") return e["message"];
  }
  return null;
}

// ---------------------------------------------------------------------------
// Read operations (Stage D)
// ---------------------------------------------------------------------------

/** Result returned by a read-only on-chain verification call */
export interface OnChainVerificationResult {
  exists: boolean;
  hashMatches: boolean;
  revoked: boolean;
  issuerAddress: string;
  /** Unix timestamp (seconds) */
  registeredAt: number;
}

/**
 * Query the CertificateRegistry contract to verify a certificate.
 *
 * This is a READ-ONLY view operation:
 * - Uses the read-only provider (no signer, no gas, no private key needed).
 * - Does not submit a blockchain transaction or modify state.
 *
 * @param certificateId   - Certificate identifier
 * @param certificateHash - SHA-256 digest as 0x-prefixed hex string (bytes32)
 * @returns Normalised on-chain verification result
 * @throws If RPC communication fails or contract reverts
 */
export async function verifyOnChain(
  certificateId: string,
  certificateHash: string
): Promise<OnChainVerificationResult> {
  const contract = getContract(); // read-only contract instance

  try {
    const [exists, hashMatches, revoked, issuer, registeredAt] =
      await contract.verifyCertificate(certificateId, certificateHash);

    return {
      exists: Boolean(exists),
      hashMatches: Boolean(hashMatches),
      revoked: Boolean(revoked),
      issuerAddress: String(issuer),
      registeredAt: Number(registeredAt),
    };
  } catch (err: unknown) {
    const message = extractRevertReason(err) ?? String(err);
    throw new Error(`[blockchain] verifyCertificate failed: ${message}`);
  }
}


// ---------------------------------------------------------------------------
// Write operations — Revocation (Phase 4)
// ---------------------------------------------------------------------------

/** Result returned by a successful on-chain revocation */
export interface OnChainRevocationResult {
  txHash: string;
  blockNumber: number;
  /** Unix timestamp (seconds) from the CertificateRevoked event */
  revokedAt: number;
}

/**
 * Revoke a certificate on the CertificateRegistry smart contract.
 *
 * Requires OWNER_PRIVATE_KEY — the contract is Ownable and only the owner
 * may revoke certificates.
 *
 * Contract revert reasons surfaced via extractRevertReason():
 *  - "Certificate not found"       → caller should map to HTTP 404
 *  - "Certificate already revoked" → caller should map to HTTP 409
 *
 * @param certificateId  - Unique identifier of the certificate to revoke
 * @returns Promise resolving to on-chain revocation details
 * @throws If the transaction reverts or the node is unreachable
 */
export async function revokeOnChain(
  certificateId: string
): Promise<OnChainRevocationResult> {
  const contract = getOwnerContract(); // throws if OWNER_PRIVATE_KEY missing

  let receipt: TransactionReceipt | null;

  try {
    // Fetch current on-chain nonce explicitly to avoid stale nonce caching
    const signer = contract.runner as import("ethers").Signer;
    const signerAddress = await signer.getAddress();
    const signerProvider = signer.provider!;
    const nonce = await signerProvider.getTransactionCount(signerAddress, "latest");

    const tx = await contract.revokeCertificate(certificateId, { nonce });
    receipt = await tx.wait(1) as TransactionReceipt | null;
  } catch (err: unknown) {
    const message = extractRevertReason(err) ?? String(err);
    throw new Error(`[blockchain] revokeCertificate failed: ${message}`);
  }

  if (!receipt) {
    throw new Error(
      "[blockchain] Revocation transaction submitted but receipt was null — the node may have dropped it."
    );
  }

  // Parse the CertificateRevoked event to get revokedAt timestamp
  let revokedAt = Math.floor(Date.now() / 1000); // fallback: current time

  try {
    const iface = contract.interface;
    for (const log of receipt.logs as Log[]) {
      try {
        const parsed = iface.parseLog({ topics: [...log.topics], data: log.data });
        if (parsed && parsed.name === "CertificateRevoked") {
          revokedAt = Number(parsed.args[2]); // revokedAt (3rd arg)
          break;
        }
      } catch {
        // Skip unparseable logs from other contracts
      }
    }
  } catch {
    // Event parsing failed — use fallback timestamp (non-fatal)
  }

  return {
    txHash: receipt.hash,
    blockNumber: receipt.blockNumber,
    revokedAt,
  };
}
