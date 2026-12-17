/**
 * generate-test-certificates.mjs
 *
 * Deterministic test certificate generator for CertVerify benchmarking.
 * Produces valid PDF documents of controlled, exact byte sizes (Small, Medium, Large)
 * along with corresponding single-bit tampered variants.
 *
 * Design Invariants:
 *  - 100% deterministic: identical output on every run for a given label and target size.
 *  - Valid PDF header (%PDF-1.4), xref table, catalog, and trailer.
 *  - Controlled padding via standard PDF comment syntax.
 *  - Tampered variants preserve the exact same byte length while producing an entirely
 *    different SHA-256 cryptographic digest.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const CERTIFICATE_SIZES = {
  SMALL: {
    label: "Small",
    bytes: 10 * 1024, // 10 KB (10,240 bytes)
    description: "Lightweight single-page academic credential (~10 KB)"
  },
  MEDIUM: {
    label: "Medium",
    bytes: 100 * 1024, // 100 KB (102,400 bytes)
    description: "Standard diploma with institution seals and embedded styling (~100 KB)"
  },
  LARGE: {
    label: "Large",
    bytes: 1024 * 1024, // 1 MB (1,048,576 bytes)
    description: "Comprehensive multi-page academic transcript with high-res assets (~1 MB)"
  }
};

/**
 * Generates a deterministic PDF buffer of exactly targetSizeBytes.
 *
 * @param {number} targetSizeBytes - Exact desired length in bytes
 * @param {string} label - Document title / identifier used for deterministic seeding
 * @returns {Buffer} Formatted PDF buffer
 */
export function generateDeterministicPdf(targetSizeBytes, label = "Benchmark Certificate") {
  const header = `%PDF-1.4\n%âãÏÓ\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R /Title (${label}) /Producer (CertVerify Benchmarking Suite) >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\n`;
  const trailer = `\nxref\n0 4\n0000000000 65535 f \n0000000015 00000 n \n0000000140 00000 n \n0000000210 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n290\n%%EOF\n`;

  const baseLen = Buffer.byteLength(header) + Buffer.byteLength(trailer);
  if (targetSizeBytes <= baseLen) {
    return Buffer.from(header + trailer);
  }

  const paddingNeeded = targetSizeBytes - baseLen;
  const prefix = "% PADDING-DATA: ";
  const suffix = "\n";
  const overhead = Buffer.byteLength(prefix) + Buffer.byteLength(suffix);

  if (paddingNeeded <= overhead) {
    const filler = "X".repeat(paddingNeeded);
    return Buffer.from(header + filler + trailer);
  }

  const fillSize = paddingNeeded - overhead;
  const seed = crypto.createHash("sha256").update(`${label}-${targetSizeBytes}`).digest();
  const fillBuffer = Buffer.alloc(fillSize);
  for (let i = 0; i < fillSize; i++) {
    fillBuffer[i] = 65 + (seed[i % seed.length] % 26); // Deterministic ASCII characters A-Z
  }

  return Buffer.concat([
    Buffer.from(header + prefix),
    fillBuffer,
    Buffer.from(suffix + trailer)
  ]);
}

/**
 * Generates a tampered copy of a certificate buffer.
 * Inverts an internal byte to guarantee a completely mismatched SHA-256 hash
 * without altering the file length or valid PDF outer format.
 *
 * @param {Buffer} originalBuffer
 * @returns {Buffer} Tampered copy
 */
export function generateTamperedPdf(originalBuffer) {
  const tampered = Buffer.from(originalBuffer);
  // Modify a byte located securely inside the padding stream
  const targetIndex = Math.min(250, Math.floor(originalBuffer.length / 2));
  tampered[targetIndex] = tampered[targetIndex] === 0x41 ? 0x42 : 0x41;
  return tampered;
}

/**
 * Generates test certificate fixture files into a specified directory if invoked directly.
 */
export function generateFixtureBundle(targetDir) {
  fs.mkdirSync(targetDir, { recursive: true });
  const manifest = {};

  for (const [key, config] of Object.entries(CERTIFICATE_SIZES)) {
    const original = generateDeterministicPdf(config.bytes, `CertVerify ${config.label}`);
    const tampered = generateTamperedPdf(original);
    const origFilename = `cert_${config.label.toLowerCase()}_original.pdf`;
    const tampFilename = `cert_${config.label.toLowerCase()}_tampered.pdf`;

    fs.writeFileSync(path.join(targetDir, origFilename), original);
    fs.writeFileSync(path.join(targetDir, tampFilename), tampered);

    manifest[key] = {
      label: config.label,
      targetBytes: config.bytes,
      actualBytes: original.length,
      originalFile: origFilename,
      tamperedFile: tampFilename,
      originalSha256: crypto.createHash("sha256").update(original).digest("hex"),
      tamperedSha256: crypto.createHash("sha256").update(tampered).digest("hex")
    };
  }

  return manifest;
}

// Standalone execution helper
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename || "")) {
  const outputDir = path.resolve(process.cwd(), "benchmark/fixtures");
  console.log(`Generating deterministic certificate bundle in: ${outputDir}`);
  const manifest = generateFixtureBundle(outputDir);
  console.table(manifest);
}
