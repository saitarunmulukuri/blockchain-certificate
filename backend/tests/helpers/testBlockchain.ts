/**
 * testBlockchain.ts
 *
 * Test-only blockchain utilities for setting up on-chain test state.
 * Never imported or executed in production.
 */

import { Contract, Wallet, JsonRpcProvider, TransactionReceipt } from "ethers";
import { BLOCKCHAIN_RPC_URL, getOwnerPrivateKey } from "../../src/config/env.js";
import { getContractArtifact } from "../../src/services/blockchain/blockchainService.js";

/**
 * Revoke a certificate on-chain for test setup.
 *
 * @param certificateId - Unique identifier of the certificate to revoke
 * @returns Transaction hash
 */
export async function revokeOnChainForTesting(
  certificateId: string
): Promise<string> {
  const artifact = getContractArtifact();
  const ownerPrivateKey = getOwnerPrivateKey();

  if (!ownerPrivateKey) {
    throw new Error("OWNER_PRIVATE_KEY must be set for test revocation setup.");
  }

  const signerProvider = new JsonRpcProvider(BLOCKCHAIN_RPC_URL);
  const signer = new Wallet(ownerPrivateKey, signerProvider);
  const contract = new Contract(artifact.address, artifact.abi, signer);

  const signerAddress = await signer.getAddress();
  const nonce = await signerProvider.getTransactionCount(signerAddress, "latest");

  const tx = await contract.revokeCertificate(certificateId, { nonce });
  const receipt = (await tx.wait(1)) as TransactionReceipt;
  if (!receipt) {
    throw new Error("Revocation transaction dropped by node.");
  }
  return receipt.hash;
}
