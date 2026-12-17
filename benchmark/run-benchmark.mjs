#!/usr/bin/env node
/**
 * run-benchmark.mjs
 *
 * Repeatable, High-Resolution Performance Benchmarking Runner for CertVerify.
 * Rigorously compares Approach 1 (Blockchain) vs Approach 2 (Conventional Database).
 *
 * Key Design Principles:
 *  - Real API Execution: Invokes identical HTTP endpoints with realistic multipart payloads.
 *  - High-Resolution Timing: Uses Node.js performance.now() (sub-millisecond accuracy).
 *  - Strict Warm-Up Protocol: Discards warm-up iterations from all statistical aggregations.
 *  - Controlled Payloads: Deterministic Small (10KB), Medium (100KB), and Large (1MB) certificates.
 *  - Telemetry Collection: Captures Hardhat transaction gas, block numbers, and SQLite file sizes.
 *  - Reproducible & Non-Destructive: Generates unique BENCH-* certificate identifiers.
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { performance } from "node:perf_hooks";
import {
  CERTIFICATE_SIZES,
  generateDeterministicPdf,
  generateTamperedPdf,
} from "./generate-test-certificates.mjs";

// ── Configuration & CLI Argument Parsing ─────────────────────────────────────
const args = process.argv.slice(2);
function getArg(flag, defaultValue) {
  const index = args.indexOf(flag);
  if (index !== -1 && index + 1 < args.length) {
    return args[index + 1];
  }
  return defaultValue;
}

const isQuick = args.includes("--quick");
const runScalability = args.includes("--scalability");

const NUM_WARMUP = parseInt(getArg("--warmup", isQuick ? "2" : "5"), 10);
const NUM_MEASURED = parseInt(getArg("--iterations", isQuick ? "5" : "30"), 10);
const BASE_URL = getArg("--url", "http://127.0.0.1:3001");
const RPC_URL = getArg("--rpc", "http://127.0.0.1:8545");

const RUN_ID = `RUN-${Date.now()}`;
const TIMESTAMP_ISO = new Date().toISOString();
const TIMESTAMP_SLUG = TIMESTAMP_ISO.replace(/[:.]/g, "-");

const RESULTS_DIR = path.resolve(process.cwd(), "benchmark/results");
const RAW_DIR = path.join(RESULTS_DIR, "raw");
const SUMMARY_DIR = path.join(RESULTS_DIR, "summary");

// ── Timing & Statistical Helper Functions ────────────────────────────────────

/**
 * Calculates standard descriptive statistics for an array of numbers.
 * @param {number[]} values
 * @returns {{ count: number, min: number, max: number, mean: number, median: number, stddev: number, p95: number }}
 */
function computeStats(values) {
  if (!values || values.length === 0) {
    return { count: 0, min: 0, max: 0, mean: 0, median: 0, stddev: 0, p95: 0 };
  }

  const sorted = [...values].sort((a, b) => a - b);
  const count = sorted.length;
  const min = sorted[0];
  const max = sorted[count - 1];
  const sum = sorted.reduce((acc, val) => acc + val, 0);
  const mean = sum / count;

  // Median
  const mid = Math.floor(count / 2);
  const median = count % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];

  // Standard deviation (sample standard deviation for n > 1)
  const variance =
    count > 1
      ? sorted.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / (count - 1)
      : 0;
  const stddev = Math.sqrt(variance);

  // 95th Percentile
  const p95Index = Math.min(count - 1, Math.floor(0.95 * count));
  const p95 = sorted[p95Index];

  return {
    count,
    min: Number(min.toFixed(3)),
    max: Number(max.toFixed(3)),
    mean: Number(mean.toFixed(3)),
    median: Number(median.toFixed(3)),
    stddev: Number(stddev.toFixed(3)),
    p95: Number(p95.toFixed(3)),
  };
}

/**
 * Builds standard multipart/form-data payload with boundary.
 */
function createMultipartPayload(fields, fileField) {
  const boundary = "----CertVerifyBenchBoundary" + crypto.randomBytes(12).toString("hex");
  const chunks = [];

  for (const [key, val] of Object.entries(fields)) {
    if (val !== undefined && val !== null) {
      chunks.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${val}\r\n`
        )
      );
    }
  }

  if (fileField) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${fileField.name}"; filename="${fileField.filename}"\r\nContent-Type: ${fileField.contentType}\r\n\r\n`
      )
    );
    chunks.push(fileField.buffer);
    chunks.push(Buffer.from(`\r\n`));
  }

  chunks.push(Buffer.from(`--${boundary}--\r\n`));

  return {
    contentType: `multipart/form-data; boundary=${boundary}`,
    body: Buffer.concat(chunks),
  };
}

/**
 * Queries Hardhat local JSON-RPC for transaction receipt to retrieve exact gas used.
 */
async function fetchTransactionReceipt(txHash) {
  if (!txHash || !txHash.startsWith("0x")) return null;
  try {
    const res = await fetch(RPC_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "eth_getTransactionReceipt",
        params: [txHash],
        id: 1,
      }),
    });
    const data = await res.json();
    if (data?.result) {
      return {
        gasUsed: parseInt(data.result.gasUsed, 16),
        blockNumber: parseInt(data.result.blockNumber, 16),
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Finds the SQLite database file size in bytes.
 */
function getDatabaseFileSize() {
  const possiblePaths = [
    path.resolve(process.cwd(), "backend/data/certificates.db"),
    path.resolve(process.cwd(), "data/certificates.db"),
  ];
  for (const p of possiblePaths) {
    if (fs.existsSync(p)) {
      return { path: p, sizeBytes: fs.statSync(p).size };
    }
  }
  return { path: "Not found", sizeBytes: 0 };
}

// ── Main Benchmarking Orchestrator ───────────────────────────────────────────
async function run() {
  console.log("===============================================================================");
  console.log("   CERTVERIFY REPEATABLE PERFORMANCE BENCHMARKING SUITE");
  console.log("   Approach 1 (Blockchain) vs Approach 2 (Conventional Database)");
  console.log("===============================================================================");
  console.log(` Run ID            : ${RUN_ID}`);
  console.log(` Timestamp         : ${TIMESTAMP_ISO}`);
  console.log(` Warm-up Trials    : ${NUM_WARMUP} per operation (excluded from statistics)`);
  console.log(` Measured Trials   : ${NUM_MEASURED} per operation`);
  console.log(` Backend Target    : ${BASE_URL}`);
  console.log(` Hardhat RPC Target: ${RPC_URL}`);
  console.log(` Scalability Suite : ${runScalability ? "ENABLED" : "DISABLED (use --scalability to run)"}`);
  console.log("-------------------------------------------------------------------------------\n");

  fs.mkdirSync(RAW_DIR, { recursive: true });
  fs.mkdirSync(SUMMARY_DIR, { recursive: true });

  // 1. Pre-flight health and environment inspection
  process.stdout.write("[1/6] Verifying service connectivity and pre-benchmark state... ");
  const healthRes = await fetch(`${BASE_URL}/api/health`).catch(() => null);
  if (!healthRes || !healthRes.ok) {
    console.error(`\n[FATAL] Backend is not reachable at ${BASE_URL}/api/health. Start backend first.`);
    process.exit(1);
  }

  const rpcRes = await fetch(RPC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", method: "eth_chainId", params: [], id: 1 }),
  }).catch(() => null);
  if (!rpcRes || !rpcRes.ok) {
    console.error(`\n[FATAL] Hardhat RPC is not reachable at ${RPC_URL}. Start Hardhat node first.`);
    process.exit(1);
  }

  const dbStart = getDatabaseFileSize();
  console.log(`OK! (SQLite initial size: ${(dbStart.sizeBytes / 1024).toFixed(1)} KB)`);

  // 2. Authenticate as Issuer
  process.stdout.write("[2/6] Authenticating benchmark client as ISSUER... ");
  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "dev-issuer", password: "DevIssuer@2024!" }),
  });
  const loginData = await loginRes.json();
  if (!loginRes.ok || !loginData?.data?.token) {
    console.error("\n[FATAL] Authentication failed. Ensure test users are seeded.");
    process.exit(1);
  }
  const issuerToken = loginData.data.token;
  console.log("OK!");

  // 3. Pre-generate deterministic certificate payloads
  process.stdout.write("[3/6] Generating deterministic certificate test buffers... ");
  const testFiles = {};
  for (const [key, conf] of Object.entries(CERTIFICATE_SIZES)) {
    const original = generateDeterministicPdf(conf.bytes, `Benchmark ${conf.label}`);
    const tampered = generateTamperedPdf(original);
    testFiles[key] = {
      label: conf.label,
      bytes: conf.bytes,
      original,
      tampered,
    };
  }
  console.log("OK! (Small 10KB, Medium 100KB, Large 1MB)");

  const rawRecords = [];

  /**
   * Helper to execute and record a single operation trial.
   */
  async function recordTrial({
    approach,
    operation,
    sizeLabel,
    fileSizeBytes,
    iteration,
    isWarmup,
    fn,
  }) {
    const t0 = performance.now();
    let success = false;
    let status = "ERROR";
    let txHash = "";
    let blockNumber = null;
    let gasUsed = null;
    let errMessage = "";

    try {
      const res = await fn();
      const t1 = performance.now();
      const durationMs = t1 - t0;

      success = res.success;
      status = res.status || (res.success ? "SUCCESS" : "FAIL");
      txHash = res.txHash || "";
      blockNumber = res.blockNumber || null;
      gasUsed = res.gasUsed || null;

      rawRecords.push({
        timestamp: new Date().toISOString(),
        runId: RUN_ID,
        approach,
        operation,
        sizeLabel,
        fileSizeBytes,
        iteration,
        isWarmup,
        durationMs: Number(durationMs.toFixed(3)),
        success,
        status,
        txHash,
        blockNumber,
        gasUsed,
        error: "",
      });

      return { durationMs, success };
    } catch (err) {
      const t1 = performance.now();
      const durationMs = t1 - t0;
      errMessage = err.message || String(err);

      rawRecords.push({
        timestamp: new Date().toISOString(),
        runId: RUN_ID,
        approach,
        operation,
        sizeLabel,
        fileSizeBytes,
        iteration,
        isWarmup,
        durationMs: Number(durationMs.toFixed(3)),
        success: false,
        status: "EXCEPTION",
        txHash: "",
        blockNumber: null,
        gasUsed: null,
        error: errMessage,
      });

      return { durationMs, success: false };
    }
  }

  // =========================================================================
  // SUITE 1 — STANDALONE SHA-256 HASHING
  // =========================================================================
  console.log("\n[4/6] Executing Suite 1: Standalone SHA-256 Cryptographic Hashing...");
  for (const [sizeKey, fileData] of Object.entries(testFiles)) {
    process.stdout.write(`  ↳ Hashing [${fileData.label}] (${fileData.bytes} bytes): `);

    // Warm-up
    for (let i = 1; i <= NUM_WARMUP; i++) {
      await recordTrial({
        approach: "STANDALONE",
        operation: "SHA256_HASH",
        sizeLabel: fileData.label,
        fileSizeBytes: fileData.bytes,
        iteration: i,
        isWarmup: true,
        fn: async () => {
          crypto.createHash("sha256").update(fileData.original).digest("hex");
          return { success: true, status: "COMPUTED" };
        },
      });
    }

    // Measured
    for (let i = 1; i <= NUM_MEASURED; i++) {
      await recordTrial({
        approach: "STANDALONE",
        operation: "SHA256_HASH",
        sizeLabel: fileData.label,
        fileSizeBytes: fileData.bytes,
        iteration: i,
        isWarmup: false,
        fn: async () => {
          crypto.createHash("sha256").update(fileData.original).digest("hex");
          return { success: true, status: "COMPUTED" };
        },
      });
    }
    console.log(`done (${NUM_MEASURED} trials)`);
  }

  // =========================================================================
  // SUITE 2 — CORE OPERATIONS: BLOCKCHAIN VS DATABASE
  // =========================================================================
  console.log("\n[5/6] Executing Suite 2: Core Certificate Operations Comparison...");

  const approaches = ["BLOCKCHAIN", "DATABASE"];
  // Measure standard operations across Small (primary baseline) and Medium/Large
  const targetSizes = ["SMALL", "MEDIUM", "LARGE"];

  for (const approach of approaches) {
    console.log(`\n  ==================== APPROACH: ${approach} ====================`);

    for (const sizeKey of targetSizes) {
      const fileData = testFiles[sizeKey];
      console.log(`  --> Payload Size: ${fileData.label} (${(fileData.bytes / 1024).toFixed(0)} KB)`);

      // 1. REGISTRATION
      process.stdout.write(`      [Registration] Warm-up (${NUM_WARMUP})... `);
      for (let i = 1; i <= NUM_WARMUP; i++) {
        const certId = `BENCH-${approach}-WARM-REG-${sizeKey}-${i}-${Date.now().toString().slice(-4)}`;
        await recordTrial({
          approach,
          operation: "REGISTRATION",
          sizeLabel: fileData.label,
          fileSizeBytes: fileData.bytes,
          iteration: i,
          isWarmup: true,
          fn: async () => {
            const { contentType, body } = createMultipartPayload(
              { certificateId: certId, recipientName: `Bench Warmup ${i}`, verificationMethod: approach },
              { name: "certificate", filename: "cert.pdf", contentType: "application/pdf", buffer: fileData.original }
            );
            const res = await fetch(`${BASE_URL}/api/certificates`, {
              method: "POST",
              headers: { Authorization: `Bearer ${issuerToken}`, "Content-Type": contentType },
              body,
            });
            const d = await res.json();
            return { success: res.status === 201 && d.success, status: "REGISTERED", txHash: d.data?.txHash };
          },
        });
      }

      process.stdout.write(`Measured (${NUM_MEASURED})... `);
      const registeredCertIds = [];
      for (let i = 1; i <= NUM_MEASURED; i++) {
        const certId = `BENCH-${approach}-REG-${sizeKey}-${i}-${Date.now().toString().slice(-4)}`;
        registeredCertIds.push(certId);
        await recordTrial({
          approach,
          operation: "REGISTRATION",
          sizeLabel: fileData.label,
          fileSizeBytes: fileData.bytes,
          iteration: i,
          isWarmup: false,
          fn: async () => {
            const { contentType, body } = createMultipartPayload(
              { certificateId: certId, recipientName: `Bench Student ${i}`, verificationMethod: approach },
              { name: "certificate", filename: "cert.pdf", contentType: "application/pdf", buffer: fileData.original }
            );
            const res = await fetch(`${BASE_URL}/api/certificates`, {
              method: "POST",
              headers: { Authorization: `Bearer ${issuerToken}`, "Content-Type": contentType },
              body,
            });
            const d = await res.json();
            let receipt = null;
            if (approach === "BLOCKCHAIN" && d.data?.txHash) {
              receipt = await fetchTransactionReceipt(d.data.txHash);
            }
            return {
              success: res.status === 201 && d.success,
              status: "REGISTERED",
              txHash: d.data?.txHash || "",
              blockNumber: receipt?.blockNumber || d.data?.blockNumber,
              gasUsed: receipt?.gasUsed,
            };
          },
        });
      }
      console.log("done.");

      // 2. VALID VERIFICATION
      process.stdout.write(`      [Valid Verify] Warm-up (${NUM_WARMUP})... `);
      const sampleCertId = registeredCertIds[0] || `BENCH-${approach}-SAMPLE`;
      for (let i = 1; i <= NUM_WARMUP; i++) {
        await recordTrial({
          approach,
          operation: "VERIFY_VALID",
          sizeLabel: fileData.label,
          fileSizeBytes: fileData.bytes,
          iteration: i,
          isWarmup: true,
          fn: async () => {
            const { contentType, body } = createMultipartPayload(
              { certificateId: sampleCertId, verificationMethod: approach },
              { name: "certificate", filename: "cert.pdf", contentType: "application/pdf", buffer: fileData.original }
            );
            const res = await fetch(`${BASE_URL}/api/certificates/verify`, {
              method: "POST",
              headers: { Authorization: `Bearer ${issuerToken}`, "Content-Type": contentType },
              body,
            });
            const d = await res.json();
            return { success: res.status === 200 && d.data?.status === "VALID", status: d.data?.status };
          },
        });
      }

      process.stdout.write(`Measured (${NUM_MEASURED})... `);
      for (let i = 1; i <= NUM_MEASURED; i++) {
        // Distribute queries across the registered certificates
        const queryCertId = registeredCertIds[(i - 1) % registeredCertIds.length];
        await recordTrial({
          approach,
          operation: "VERIFY_VALID",
          sizeLabel: fileData.label,
          fileSizeBytes: fileData.bytes,
          iteration: i,
          isWarmup: false,
          fn: async () => {
            const { contentType, body } = createMultipartPayload(
              { certificateId: queryCertId, verificationMethod: approach },
              { name: "certificate", filename: "cert.pdf", contentType: "application/pdf", buffer: fileData.original }
            );
            const res = await fetch(`${BASE_URL}/api/certificates/verify`, {
              method: "POST",
              headers: { Authorization: `Bearer ${issuerToken}`, "Content-Type": contentType },
              body,
            });
            const d = await res.json();
            return { success: res.status === 200 && d.data?.status === "VALID", status: d.data?.status };
          },
        });
      }
      console.log("done.");

      // 3. TAMPERED VERIFICATION
      process.stdout.write(`      [Tampered Ver] Warm-up (${NUM_WARMUP})... `);
      for (let i = 1; i <= NUM_WARMUP; i++) {
        await recordTrial({
          approach,
          operation: "VERIFY_TAMPERED",
          sizeLabel: fileData.label,
          fileSizeBytes: fileData.bytes,
          iteration: i,
          isWarmup: true,
          fn: async () => {
            const { contentType, body } = createMultipartPayload(
              { certificateId: sampleCertId, verificationMethod: approach },
              { name: "certificate", filename: "cert_tamp.pdf", contentType: "application/pdf", buffer: fileData.tampered }
            );
            const res = await fetch(`${BASE_URL}/api/certificates/verify`, {
              method: "POST",
              headers: { Authorization: `Bearer ${issuerToken}`, "Content-Type": contentType },
              body,
            });
            const d = await res.json();
            return { success: res.status === 200 && d.data?.status === "TAMPERED", status: d.data?.status };
          },
        });
      }

      process.stdout.write(`Measured (${NUM_MEASURED})... `);
      for (let i = 1; i <= NUM_MEASURED; i++) {
        const queryCertId = registeredCertIds[(i - 1) % registeredCertIds.length];
        await recordTrial({
          approach,
          operation: "VERIFY_TAMPERED",
          sizeLabel: fileData.label,
          fileSizeBytes: fileData.bytes,
          iteration: i,
          isWarmup: false,
          fn: async () => {
            const { contentType, body } = createMultipartPayload(
              { certificateId: queryCertId, verificationMethod: approach },
              { name: "certificate", filename: "cert_tamp.pdf", contentType: "application/pdf", buffer: fileData.tampered }
            );
            const res = await fetch(`${BASE_URL}/api/certificates/verify`, {
              method: "POST",
              headers: { Authorization: `Bearer ${issuerToken}`, "Content-Type": contentType },
              body,
            });
            const d = await res.json();
            return { success: res.status === 200 && d.data?.status === "TAMPERED", status: d.data?.status };
          },
        });
      }
      console.log("done.");
    }

    // 4. REVOCATION (Operation on ID, independent of file payload size)
    console.log(`  --> Operation: Certificate Revocation`);
    process.stdout.write(`      [Revocation]   Warm-up (${NUM_WARMUP})... `);
    // Register temporary certificates to revoke during warm-up
    for (let i = 1; i <= NUM_WARMUP; i++) {
      const warmRevokeCertId = `BENCH-${approach}-WARM-REV-${i}-${Date.now().toString().slice(-4)}`;
      const { contentType, body } = createMultipartPayload(
        { certificateId: warmRevokeCertId, verificationMethod: approach },
        { name: "certificate", filename: "c.pdf", contentType: "application/pdf", buffer: testFiles.SMALL.original }
      );
      await fetch(`${BASE_URL}/api/certificates`, {
        method: "POST",
        headers: { Authorization: `Bearer ${issuerToken}`, "Content-Type": contentType },
        body,
      });

      await recordTrial({
        approach,
        operation: "REVOCATION",
        sizeLabel: "N/A",
        fileSizeBytes: 0,
        iteration: i,
        isWarmup: true,
        fn: async () => {
          const endpoint =
            approach === "BLOCKCHAIN"
              ? `${BASE_URL}/api/certificates/${warmRevokeCertId}/revoke`
              : `${BASE_URL}/api/certificates/database/${warmRevokeCertId}/revoke`;
          const res = await fetch(endpoint, {
            method: "POST",
            headers: { Authorization: `Bearer ${issuerToken}` },
          });
          const d = await res.json();
          return { success: res.status === 200 && d.success, status: "REVOKED", txHash: d.data?.txHash };
        },
      });
    }

    process.stdout.write(`Measured (${NUM_MEASURED})... `);
    // Pre-register batch of certificates to be revoked
    const toRevokeCertIds = [];
    for (let i = 1; i <= NUM_MEASURED; i++) {
      const id = `BENCH-${approach}-TO-REV-${i}-${Date.now().toString().slice(-4)}`;
      toRevokeCertIds.push(id);
      const { contentType, body } = createMultipartPayload(
        { certificateId: id, verificationMethod: approach },
        { name: "certificate", filename: "c.pdf", contentType: "application/pdf", buffer: testFiles.SMALL.original }
      );
      await fetch(`${BASE_URL}/api/certificates`, {
        method: "POST",
        headers: { Authorization: `Bearer ${issuerToken}`, "Content-Type": contentType },
        body,
      });
    }

    for (let i = 1; i <= NUM_MEASURED; i++) {
      const revokeTargetId = toRevokeCertIds[i - 1];
      await recordTrial({
        approach,
        operation: "REVOCATION",
        sizeLabel: "N/A",
        fileSizeBytes: 0,
        iteration: i,
        isWarmup: false,
        fn: async () => {
          const endpoint =
            approach === "BLOCKCHAIN"
              ? `${BASE_URL}/api/certificates/${revokeTargetId}/revoke`
              : `${BASE_URL}/api/certificates/database/${revokeTargetId}/revoke`;
          const res = await fetch(endpoint, {
            method: "POST",
            headers: { Authorization: `Bearer ${issuerToken}` },
          });
          const d = await res.json();
          let receipt = null;
          if (approach === "BLOCKCHAIN" && d.data?.txHash) {
            receipt = await fetchTransactionReceipt(d.data.txHash);
          }
          return {
            success: res.status === 200 && d.success,
            status: "REVOKED",
            txHash: d.data?.txHash || "",
            blockNumber: receipt?.blockNumber || d.data?.blockNumber,
            gasUsed: receipt?.gasUsed,
          };
        },
      });
    }
    console.log("done.");

    // 5. NOT_FOUND VERIFICATION
    console.log(`  --> Operation: Nonexistent Certificate Verification (NOT_FOUND)`);
    process.stdout.write(`      [Not Found]    Warm-up (${NUM_WARMUP})... `);
    for (let i = 1; i <= NUM_WARMUP; i++) {
      await recordTrial({
        approach,
        operation: "VERIFY_NOT_FOUND",
        sizeLabel: "Small",
        fileSizeBytes: testFiles.SMALL.bytes,
        iteration: i,
        isWarmup: true,
        fn: async () => {
          const { contentType, body } = createMultipartPayload(
            { certificateId: `NONEXISTENT-WARM-${i}`, verificationMethod: approach },
            { name: "certificate", filename: "c.pdf", contentType: "application/pdf", buffer: testFiles.SMALL.original }
          );
          const res = await fetch(`${BASE_URL}/api/certificates/verify`, {
            method: "POST",
            headers: { Authorization: `Bearer ${issuerToken}`, "Content-Type": contentType },
            body,
          });
          const d = await res.json();
          return { success: res.status === 200 && d.data?.status === "NOT_FOUND", status: d.data?.status };
        },
      });
    }

    process.stdout.write(`Measured (${NUM_MEASURED})... `);
    for (let i = 1; i <= NUM_MEASURED; i++) {
      await recordTrial({
        approach,
        operation: "VERIFY_NOT_FOUND",
        sizeLabel: "Small",
        fileSizeBytes: testFiles.SMALL.bytes,
        iteration: i,
        isWarmup: false,
        fn: async () => {
          const { contentType, body } = createMultipartPayload(
            { certificateId: `NONEXISTENT-MEASURED-${i}-${Date.now()}`, verificationMethod: approach },
            { name: "certificate", filename: "c.pdf", contentType: "application/pdf", buffer: testFiles.SMALL.original }
          );
          const res = await fetch(`${BASE_URL}/api/certificates/verify`, {
            method: "POST",
            headers: { Authorization: `Bearer ${issuerToken}`, "Content-Type": contentType },
            body,
          });
          const d = await res.json();
          return { success: res.status === 200 && d.data?.status === "NOT_FOUND", status: d.data?.status };
        },
      });
    }
    console.log("done.");
  }

  // =========================================================================
  // SUITE 3 — REGISTRY VOLUME SCALABILITY EXPERIMENT (OPTIONAL / CONDITIONAL)
  // =========================================================================
  const scalabilitySummaries = [];
  if (runScalability) {
    console.log("\n[6/6] Executing Suite 3: Registry Volume Scalability Experiment...");
    const volumes = [10, 25, 50, 100];

    for (const approach of approaches) {
      console.log(`  Scale Test: ${approach}`);
      for (const volume of volumes) {
        process.stdout.write(`    ↳ Volume milestone ${volume} certs: Seeding... `);
        const seededIds = [];
        for (let i = 1; i <= volume; i++) {
          const id = `BENCH-SCALE-${approach}-VOL${volume}-${i}-${Date.now().toString().slice(-4)}`;
          seededIds.push(id);
          const { contentType, body } = createMultipartPayload(
            { certificateId: id, verificationMethod: approach },
            { name: "certificate", filename: "c.pdf", contentType: "application/pdf", buffer: testFiles.SMALL.original }
          );
          await fetch(`${BASE_URL}/api/certificates`, {
            method: "POST",
            headers: { Authorization: `Bearer ${issuerToken}`, "Content-Type": contentType },
            body,
          });
        }

        process.stdout.write(`Verifying (10 trials)... `);
        const timings = [];
        for (let i = 1; i <= 10; i++) {
          const targetId = seededIds[i % seededIds.length];
          const t0 = performance.now();
          const { contentType, body } = createMultipartPayload(
            { certificateId: targetId, verificationMethod: approach },
            { name: "certificate", filename: "c.pdf", contentType: "application/pdf", buffer: testFiles.SMALL.original }
          );
          const res = await fetch(`${BASE_URL}/api/certificates/verify`, {
            method: "POST",
            headers: { Authorization: `Bearer ${issuerToken}`, "Content-Type": contentType },
            body,
          });
          const d = await res.json();
          const t1 = performance.now();
          if (res.status === 200 && d.data?.status === "VALID") {
            timings.push(t1 - t0);
          }
        }
        const stats = computeStats(timings);
        scalabilitySummaries.push({
          approach,
          volume,
          ...stats,
        });
        console.log(`Mean: ${stats.mean} ms, Median: ${stats.median} ms`);
      }
    }
  } else {
    console.log("\n[6/6] Skipping Suite 3 (Registry Volume Scalability). Run with --scalability to execute.");
  }

  const dbEnd = getDatabaseFileSize();

  // =========================================================================
  // STATISTICAL AGGREGATION & REPORT GENERATION
  // =========================================================================
  console.log("\n===============================================================================");
  console.log("   BENCHMARK COMPLETED — GENERATING SUMMARY & MACHINE-READABLE OUTPUT");
  console.log("===============================================================================\n");

  // Filter out warm-up records for summary statistics
  const measuredRecords = rawRecords.filter((r) => !r.isWarmup);

  // Group by (approach, operation, sizeLabel)
  const groups = new Map();
  for (const r of measuredRecords) {
    const key = `${r.approach}::${r.operation}::${r.sizeLabel}`;
    if (!groups.has(key)) {
      groups.set(key, {
        approach: r.approach,
        operation: r.operation,
        sizeLabel: r.sizeLabel,
        fileSizeBytes: r.fileSizeBytes,
        durations: [],
        gasList: [],
        total: 0,
        successCount: 0,
      });
    }
    const g = groups.get(key);
    g.total += 1;
    if (r.success) {
      g.successCount += 1;
      g.durations.push(r.durationMs);
      if (r.gasUsed !== null && r.gasUsed !== undefined) {
        g.gasList.push(r.gasUsed);
      }
    }
  }

  const summaries = [];
  for (const g of groups.values()) {
    const stats = computeStats(g.durations);
    const successRatePct = Number(((g.successCount / g.total) * 100).toFixed(1));
    const avgGasUsed =
      g.gasList.length > 0
        ? Math.round(g.gasList.reduce((a, b) => a + b, 0) / g.gasList.length)
        : null;

    summaries.push({
      runId: RUN_ID,
      approach: g.approach,
      operation: g.operation,
      sizeLabel: g.sizeLabel,
      fileSizeBytes: g.fileSizeBytes,
      sampleCount: stats.count,
      minMs: stats.min,
      maxMs: stats.max,
      meanMs: stats.mean,
      medianMs: stats.median,
      stddevMs: stats.stddev,
      p95Ms: stats.p95,
      successRatePct,
      avgGasUsed,
    });
  }

  // 1. Output Raw CSV
  const rawCsvHeader = [
    "timestamp",
    "run_id",
    "approach",
    "operation",
    "size_label",
    "file_size_bytes",
    "iteration",
    "is_warmup",
    "duration_ms",
    "success",
    "status",
    "tx_hash",
    "block_number",
    "gas_used",
    "error",
  ].join(",");

  const rawCsvLines = [
    rawCsvHeader,
    ...rawRecords.map((r) =>
      [
        r.timestamp,
        r.runId,
        r.approach,
        r.operation,
        r.sizeLabel,
        r.fileSizeBytes,
        r.iteration,
        r.isWarmup ? "1" : "0",
        r.durationMs,
        r.success ? "1" : "0",
        r.status,
        `"${r.txHash}"`,
        r.blockNumber !== null ? r.blockNumber : "",
        r.gasUsed !== null ? r.gasUsed : "",
        `"${r.error.replace(/"/g, '""')}"`,
      ].join(",")
    ),
  ].join("\n");

  const rawCsvPath = path.join(RAW_DIR, "benchmark_raw.csv");
  const rawCsvTimestamped = path.join(RAW_DIR, `benchmark_raw_${TIMESTAMP_SLUG}.csv`);
  fs.writeFileSync(rawCsvPath, rawCsvLines, "utf8");
  fs.writeFileSync(rawCsvTimestamped, rawCsvLines, "utf8");

  // 2. Output Summary CSV
  const summaryCsvHeader = [
    "run_id",
    "approach",
    "operation",
    "size_label",
    "file_size_bytes",
    "sample_count",
    "min_ms",
    "max_ms",
    "mean_ms",
    "median_ms",
    "stddev_ms",
    "p95_ms",
    "success_rate_pct",
    "avg_gas_used",
  ].join(",");

  const summaryCsvLines = [
    summaryCsvHeader,
    ...summaries.map((s) =>
      [
        s.runId,
        s.approach,
        s.operation,
        s.sizeLabel,
        s.fileSizeBytes,
        s.sampleCount,
        s.minMs,
        s.maxMs,
        s.meanMs,
        s.medianMs,
        s.stddevMs,
        s.p95Ms,
        s.successRatePct,
        s.avgGasUsed !== null ? s.avgGasUsed : "",
      ].join(",")
    ),
  ].join("\n");

  const summaryCsvPath = path.join(SUMMARY_DIR, "benchmark_summary.csv");
  const summaryCsvTimestamped = path.join(SUMMARY_DIR, `benchmark_summary_${TIMESTAMP_SLUG}.csv`);
  fs.writeFileSync(summaryCsvPath, summaryCsvLines, "utf8");
  fs.writeFileSync(summaryCsvTimestamped, summaryCsvLines, "utf8");

  // 3. Output Run Metadata & Summary JSON
  const runJson = {
    metadata: {
      runId: RUN_ID,
      timestamp: TIMESTAMP_ISO,
      warmupTrials: NUM_WARMUP,
      measuredTrials: NUM_MEASURED,
      environment: {
        os: `${os.type()} ${os.release()} (${os.arch()})`,
        cpus: os.cpus().length > 0 ? `${os.cpus().length}x ${os.cpus()[0].model}` : "Unknown",
        totalMemoryBytes: os.totalmem(),
        freeMemoryBytes: os.freemem(),
        nodeVersion: process.version,
      },
      storage: {
        sqliteInitialBytes: dbStart.sizeBytes,
        sqliteFinalBytes: dbEnd.sizeBytes,
        sqliteGrowthBytes: dbEnd.sizeBytes - dbStart.sizeBytes,
      },
    },
    summaries,
    scalability: scalabilitySummaries,
  };

  const jsonPath = path.join(SUMMARY_DIR, "benchmark_run.json");
  const jsonTimestamped = path.join(SUMMARY_DIR, `benchmark_run_${TIMESTAMP_SLUG}.json`);
  fs.writeFileSync(jsonPath, JSON.stringify(runJson, null, 2), "utf8");
  fs.writeFileSync(jsonTimestamped, JSON.stringify(runJson, null, 2), "utf8");

  // ── Print CLI Summary Table ────────────────────────────────────────────────
  console.log("SUMMARY BENCHMARK RESULTS (Measurements in milliseconds):");
  console.table(
    summaries.map((s) => ({
      Approach: s.approach,
      Operation: s.operation,
      Payload: s.sizeLabel,
      Samples: s.sampleCount,
      "Mean (ms)": s.meanMs,
      "Median (ms)": s.medianMs,
      "Min (ms)": s.minMs,
      "Max (ms)": s.maxMs,
      "P95 (ms)": s.p95Ms,
      "StdDev (ms)": s.stddevMs,
      "Success %": s.successRatePct,
      "Avg Gas": s.avgGasUsed || "—",
    }))
  );

  console.log("STORAGE TELEMETRY:");
  console.log(` SQLite Database: ${(dbStart.sizeBytes / 1024).toFixed(1)} KB -> ${(dbEnd.sizeBytes / 1024).toFixed(1)} KB (+${((dbEnd.sizeBytes - dbStart.sizeBytes) / 1024).toFixed(1)} KB)`);

  console.log("\nOUTPUT ARTIFACTS GENERATED:");
  console.log(`  Raw Dataset (CSV)    : ${rawCsvPath}`);
  console.log(`  Summary Report (CSV) : ${summaryCsvPath}`);
  console.log(`  Run Manifest (JSON)  : ${jsonPath}`);
  console.log("===============================================================================\n");
}

run().catch((err) => {
  console.error("\n[ERROR] Benchmark execution failed:", err);
  process.exit(1);
});
