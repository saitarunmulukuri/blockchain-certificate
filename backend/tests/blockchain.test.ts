/**
 * blockchain.test.ts
 *
 * Tests for the deployment artifact loader and blockchain service.
 *
 * The artifact loader tests are pure file-system tests — they do not
 * require a running Hardhat node.
 *
 * The connectivity test DOES require a running Hardhat node at
 * http://127.0.0.1:8545.  It is marked so the output is clear when
 * the node is not running.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Resolve the deployment artifact path relative to this test file.
// tests/ → backend/ → blockchain-certificate-verification/ → blockchain/
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEPLOYMENT_FILE = path.resolve(
  __dirname,
  "../../blockchain/deployments/localhost.json"
);

describe("ArtifactLoader — deployment file", () => {
  it("deployment file exists and can be read", async () => {
    const { readFileSync } = await import("node:fs");
    let raw: string;
    try {
      raw = readFileSync(DEPLOYMENT_FILE, "utf8");
    } catch {
      assert.fail(
        `Deployment file not found at ${DEPLOYMENT_FILE}.\n` +
          "Run: cd blockchain && npx hardhat run scripts/deploy.ts --network localhost"
      );
    }
    const parsed = JSON.parse(raw) as { address?: string };
    assert.ok(parsed.address, "deployment record must have an address field");
    assert.match(
      parsed.address,
      /^0x[0-9a-fA-F]{40}$/,
      "address must be a valid Ethereum address"
    );
  });

  it("loadContractArtifact returns a valid ContractArtifact", () => {
    const { loadContractArtifact } = require("../src/services/blockchain/artifactLoader.js");
    const artifact = loadContractArtifact(DEPLOYMENT_FILE) as {
      address: string;
      abi: unknown[];
      chainId: number;
    };

    assert.match(artifact.address, /^0x[0-9a-fA-F]{40}$/, "address must be valid");
    assert.ok(Array.isArray(artifact.abi), "abi must be an array");
    assert.ok(artifact.abi.length > 0, "abi must not be empty");
    assert.strictEqual(artifact.chainId, 31337, "chainId must be 31337 (Hardhat local)");
  });

  it("ABI contains registerCertificate, verifyCertificate, revokeCertificate", () => {
    const { loadContractArtifact } = require("../src/services/blockchain/artifactLoader.js");
    const artifact = loadContractArtifact(DEPLOYMENT_FILE) as {
      abi: Array<{ name?: string; type: string }>;
    };

    const functionNames = artifact.abi
      .filter((item) => item.type === "function")
      .map((item) => item.name);

    assert.ok(functionNames.includes("registerCertificate"), "ABI must include registerCertificate");
    assert.ok(functionNames.includes("verifyCertificate"), "ABI must include verifyCertificate");
    assert.ok(functionNames.includes("revokeCertificate"), "ABI must include revokeCertificate");
  });

  it("throws a descriptive error for a missing deployment file", () => {
    const { loadContractArtifact } = require("../src/services/blockchain/artifactLoader.js");
    assert.throws(
      () => loadContractArtifact("/nonexistent/path/to/deployment.json"),
      /ArtifactLoader/,
      "should throw with [ArtifactLoader] in message"
    );
  });
});

describe("BlockchainService — connectivity (requires running Hardhat node)", () => {
  it("checkBlockchainConnectivity returns connected=true when node is running", async () => {
    const isNodeRunning = await (async () => {
      try {
        const res = await fetch("http://127.0.0.1:8545", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jsonrpc: "2.0",
            method: "eth_blockNumber",
            params: [],
            id: 1,
          }),
          signal: AbortSignal.timeout(1000),
        });
        if (!res.ok) return false;
        const data = (await res.json()) as { result?: string };
        return typeof data?.result === "string";
      } catch {
        return false;
      }
    })();

    if (!isNodeRunning) {
      console.warn(
        "[test] Skipping connectivity test: Hardhat node not reachable at http://127.0.0.1:8545"
      );
      return;
    }

    const { initializeBlockchainService, checkBlockchainConnectivity } =
      require("../src/services/blockchain/blockchainService.js");

    try {
      initializeBlockchainService();
    } catch {
      assert.fail(
        "Could not initialize blockchain service. " +
          "Ensure the Hardhat node is running and the contract is deployed."
      );
    }

    const result = (await checkBlockchainConnectivity()) as {
      connected: boolean;
      blockNumber?: number;
      chainId?: number;
      contractCodePresent?: boolean;
      error?: string;
    };

    if (!result.connected) {
      assert.fail(
        `Blockchain node not reachable: ${result.error ?? "unknown error"}. ` +
          "Run: cd blockchain && npx hardhat node"
      );
    }

    assert.strictEqual(result.connected, true);
    assert.ok(typeof result.blockNumber === "number", "blockNumber should be a number");
    assert.strictEqual(result.chainId, 31337, "chainId should be 31337");
    assert.ok(result.contractCodePresent, "contract code should be present at the address");
  });
});
