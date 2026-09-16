/**
 * artifactLoader.ts
 *
 * Blockchain deployment artifact loader.
 *
 * Reads the JSON file produced by blockchain/scripts/deploy.ts and
 * resolves the Hardhat-compiled ABI from the artifact path recorded
 * in that deployment file.
 *
 * Neither the contract address nor the ABI is hard-coded here.
 * Both are always read from disk at runtime from:
 *
 *   blockchain/deployments/localhost.json   (deployment record)
 *   blockchain/artifacts/contracts/...      (Hardhat compilation artifact)
 *
 * If either file is missing or malformed, a descriptive error is thrown
 * so the developer knows exactly what is missing.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { BLOCKCHAIN_DEPLOYMENT_FILE } from "../../config/env.js";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Shape of blockchain/deployments/localhost.json */
export interface DeploymentRecord {
  contractName: string;
  address: string;
  deployer: string;
  chainId: number;
  deployedAt: string;
  /** Path to Hardhat artifact JSON, relative to the deployment file itself */
  artifactPath: string;
}

/** ABI item shape (enough for ethers.js — full typing not required) */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AbiItem = Record<string, any>;

/** Everything the blockchain service needs to attach to the contract */
export interface ContractArtifact {
  address: string;
  abi: AbiItem[];
  contractName: string;
  chainId: number;
  deployer: string;
  deployedAt: string;
}

// ---------------------------------------------------------------------------
// Loader
// ---------------------------------------------------------------------------

/**
 * Load the deployment record and resolve the full ABI from disk.
 *
 * @param deploymentFilePath - Optional override (defaults to env config)
 * @returns ContractArtifact ready for use with ethers.js
 * @throws If the deployment file or ABI artifact is missing/invalid
 */
export function loadContractArtifact(
  deploymentFilePath?: string
): ContractArtifact {
  const deployPath = deploymentFilePath ?? BLOCKCHAIN_DEPLOYMENT_FILE;

  // --- Step 1: Read and validate the deployment record ---
  let deploymentRecord: DeploymentRecord;
  try {
    const raw = readFileSync(deployPath, "utf8");
    deploymentRecord = JSON.parse(raw) as DeploymentRecord;
  } catch (err) {
    throw new Error(
      `[ArtifactLoader] Cannot read deployment file at: ${deployPath}\n` +
        `  Make sure the local Hardhat node is running and the contract is deployed:\n` +
        `    cd blockchain && npx hardhat node\n` +
        `    npx hardhat run scripts/deploy.ts --network localhost\n` +
        `  Original error: ${String(err)}`
    );
  }

  if (!deploymentRecord.address || deploymentRecord.address.trim() === "") {
    throw new Error(
      `[ArtifactLoader] Deployment record at ${deployPath} is missing 'address'.`
    );
  }

  if (!deploymentRecord.artifactPath) {
    throw new Error(
      `[ArtifactLoader] Deployment record at ${deployPath} is missing 'artifactPath'.`
    );
  }

  // --- Step 2: Resolve the Hardhat artifact (ABI) ---
  // artifactPath is relative to the deployment file's directory
  const artifactAbsPath = path.resolve(
    path.dirname(deployPath),
    deploymentRecord.artifactPath
  );

  let hardhatArtifact: { abi: AbiItem[] };
  try {
    const raw = readFileSync(artifactAbsPath, "utf8");
    hardhatArtifact = JSON.parse(raw) as { abi: AbiItem[] };
  } catch (err) {
    throw new Error(
      `[ArtifactLoader] Cannot read Hardhat artifact at: ${artifactAbsPath}\n` +
        `  Run 'npx hardhat compile' in the blockchain directory.\n` +
        `  Original error: ${String(err)}`
    );
  }

  if (!Array.isArray(hardhatArtifact.abi) || hardhatArtifact.abi.length === 0) {
    throw new Error(
      `[ArtifactLoader] Hardhat artifact at ${artifactAbsPath} has an empty or missing 'abi' array.`
    );
  }

  return {
    address: deploymentRecord.address,
    abi: hardhatArtifact.abi,
    contractName: deploymentRecord.contractName,
    chainId: deploymentRecord.chainId,
    deployer: deploymentRecord.deployer,
    deployedAt: deploymentRecord.deployedAt,
  };
}
