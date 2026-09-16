import { network } from "hardhat";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// Connect to whichever network is selected (default: hardhatMainnet, or
// pass --network localhost to target a running `npx hardhat node` instance).
const conn = await network.create();
const { ethers } = conn;

const [deployer] = await ethers.getSigners();

console.log("Network:  ", conn.networkName);
console.log("Deployer: ", deployer.address);
console.log("Deploying CertificateRegistry...");

const CertificateRegistry =
  await ethers.getContractFactory("CertificateRegistry");

const registry = await CertificateRegistry.deploy(deployer.address);
await registry.waitForDeployment();

const contractAddress = await registry.getAddress();
const { chainId } = await ethers.provider.getNetwork();

console.log("CertificateRegistry deployed to:", contractAddress);
console.log("Chain ID:", chainId.toString());

// ---------------------------------------------------------------------------
// Write a machine-readable deployment artifact so the backend can read it
// without duplicating ABI manually.
//
// Output: blockchain/deployments/<networkName>.json
//   {
//     "contractName": "CertificateRegistry",
//     "address": "0x...",
//     "deployer": "0x...",
//     "chainId": 31337,
//     "deployedAt": "2026-...",
//     "artifactPath": "../artifacts/contracts/CertificateRegistry.sol/CertificateRegistry.json"
//   }
//
// The backend resolves `artifactPath` relative to this deployment file to
// import the compiled ABI via `JSON.parse(fs.readFileSync(...))`.
// ---------------------------------------------------------------------------

const deploymentsDir = path.resolve(
  fileURLToPath(new URL(".", import.meta.url)),
  "../deployments"
);

if (!fs.existsSync(deploymentsDir)) {
  fs.mkdirSync(deploymentsDir, { recursive: true });
}

const artifactRelPath =
  "../artifacts/contracts/CertificateRegistry.sol/CertificateRegistry.json";

const deploymentRecord = {
  contractName: "CertificateRegistry",
  address: contractAddress,
  deployer: deployer.address,
  chainId: Number(chainId),
  deployedAt: new Date().toISOString(),
  artifactPath: artifactRelPath,
};

const outputPath = path.join(deploymentsDir, `${conn.networkName}.json`);
fs.writeFileSync(outputPath, JSON.stringify(deploymentRecord, null, 2));

console.log("Deployment artifact written to:", outputPath);

await conn.close();