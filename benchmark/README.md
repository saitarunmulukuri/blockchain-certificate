# CertVerify Performance Benchmarking Suite: Blockchain vs Conventional Database

This directory contains the repeatable performance measurement and empirical benchmarking infrastructure for **CertVerify (CNS Project 97)**.

It provides a direct, fair, and controlled empirical comparison between two technical architectures addressing the exact same certificate verification problem:
- **Approach 1 (Blockchain)**: SHA-256 fingerprinting anchored to an Ethereum smart contract ledger deployed on Hardhat local blockchain, accessed via JSON-RPC.
- **Approach 2 (Conventional Database)**: SHA-256 fingerprinting anchored to an indexed centralized SQLite database table.

---

## 1. Prerequisites

- **Operating System**: Windows, macOS, or Linux.
- **Node.js**: Version 20.0.0 or higher (v24+ recommended).
- **Hardhat**: Local Hardhat Ethereum JSON-RPC node running on port 8545.
- **Backend API**: Express + TypeScript server running on port 3001.
- **SQLite**: Node.js built-in SQLite engine (`--experimental-sqlite`).

---

## 2. Architecture & Timing Boundaries

All operations are timed using Node.js high-resolution `performance.now()`, which provides sub-millisecond precision.

```
                  ┌─────────────────────────────────────────────────────────┐
                  │                 HIGH-RESOLUTION TIMING                   │
                  │              (performance.now() boundary)               │
                  └────────────────────────────┬────────────────────────────┘
                                               │
                                       HTTP Request Sent
                                               │
                                 ┌─────────────┴─────────────┐
                                 │                           │
                            Approach 1                  Approach 2
                            BLOCKCHAIN                   DATABASE
                                 │                           │
                          Express Router              Express Router
                                 │                           │
                          Multer (Memory)             Multer (Memory)
                                 │                           │
                          SHA-256 Hashing             SHA-256 Hashing
                                 │                           │
                         JSON-RPC (Port 8545)        SQLite Engine
                                 │                           │
                         Solidity Contract           Indexed B-Tree Table
                                 │                           │
                          Mined in Block              ACID Transaction
                                 │                           │
                                 └─────────────┬─────────────┘
                                               │
                                      HTTP Response Parsed
                                               │
                  ┌────────────────────────────┴────────────────────────────┐
                  │                    TIMER STOPS HERE                     │
                  └─────────────────────────────────────────────────────────┘
```

### Exact Timing Boundaries
1. **API Operations (Registration, Verification, Revocation)**:
   - **Start**: Immediately before issuing the HTTP `fetch()` call.
   - **Stop**: Immediately after the full JSON response payload is parsed into memory.
   - **Includes**: Network loopback traversal, Express middleware execution, Multer file parsing in memory, SHA-256 server computation, trusted record execution (Hardhat JSON-RPC transaction or SQLite disk read/write), response JSON serialization, and client response parsing.
   - **Excludes**: Any browser UI rendering or animation delays.
2. **Standalone SHA-256 Hashing**:
   - **Start**: Immediately before `crypto.createHash('sha256').update(buffer)`.
   - **Stop**: Immediately after `.digest('hex')`.
   - **Purpose**: Establishes an independent cryptographic baseline isolated from RPC and database operations.

---

## 3. How to Run the Benchmark

### Step 1: Start the Hardhat Blockchain Node
From the project root:
```bash
cd blockchain
npx hardhat node
```
*(In a separate terminal, deploy the contract if starting fresh)*:
```bash
cd blockchain
npx hardhat run scripts/deploy.ts --network localhost
```

### Step 2: Start the Backend Service
From the project root:
```bash
cd backend
npm run dev
```

### Step 3: Execute the Benchmark
From either the project root or the `backend/` directory:

```bash
# Standard comprehensive benchmark (5 warm-ups, 30 measured iterations per op/size)
npm run benchmark

# Fast validation dry-run (2 warm-ups, 5 measured iterations per op/size)
npm run benchmark:quick

# Full benchmark including the registry volume scalability experiment
npm run benchmark:scale
```

Direct script invocation with custom flags is also supported:
```bash
node benchmark/run-benchmark.mjs --iterations 50 --warmup 5 --url http://127.0.0.1:3001
```

---

## 4. Controlled Test Payloads

Test payloads are generated deterministically by `generate-test-certificates.mjs`. Each file is a valid PDF-1.4 document containing valid catalog, pages, and trailer structures:

| Payload Tier | Exact Size (Bytes) | Exact Size (KB/MB) | Description |
| :--- | :--- | :--- | :--- |
| **Small** | `10,240` | `10 KB` | Lightweight single-page certificate |
| **Medium** | `102,400` | `100 KB` | Standard diploma with institutional graphics |
| **Large** | `1,048,576` | `1 MB` | Multi-page academic transcript bundle |

For each payload tier, a single-byte tampered variant is deterministically constructed:
- Preserves the **exact same byte count**.
- Modifies a single byte within the data stream.
- Generates a **completely different SHA-256 digest**, triggering authoritative `TAMPERED` detection.

---

## 5. Operations Evaluated

1. **`SHA256_HASH`**: Standalone in-memory cryptographic hashing baseline across Small, Medium, Large.
2. **`REGISTRATION`**: Full certificate registration pipeline creating authoritative records on-chain (Hardhat) vs on-disk (SQLite).
3. **`VERIFY_VALID`**: Verification of unmodified original certificates returning authoritative `VALID` state.
4. **`VERIFY_TAMPERED`**: Verification of single-byte altered certificates returning authoritative `TAMPERED` state.
5. **`REVOCATION`**: Revocation of active certificates on smart contract vs SQLite record update to `is_revoked = 1`.
6. **`VERIFY_NOT_FOUND`**: Verification of nonexistent certificate IDs confirming proper handling of unregistered records.
7. **`SCALABILITY`** *(optional with `--scalability`)*: Evaluates whether verification latency changes across varying registered registry volumes (10, 25, 50, 100 certificates).

---

## 6. Warm-Up & Statistical Methodology

- **Warm-Up Exclusion**: Every operation undergoes 5 warm-up trials to prime JIT compilation, connection pooling, and disk cache. **Warm-up measurements are strictly excluded from all summary statistics.**
- **Sample Count**: Default 30 measured trials per operation, payload tier, and technical approach ($N = 30$).
- **Statistical Metrics Computed**:
  - **Count ($N$)**: Total valid measured trials.
  - **Min**: Lowest observed latency in milliseconds.
  - **Max**: Highest observed latency in milliseconds.
  - **Mean ($\mu$)**: Arithmetic average latency in milliseconds:
    $$\mu = \frac{1}{N}\sum_{i=1}^N x_i$$
  - **Median**: 50th percentile (robust against network/RPC outliers).
  - **Standard Deviation ($\sigma$)**: Sample standard deviation:
    $$\sigma = \sqrt{\frac{1}{N-1}\sum_{i=1}^N (x_i - \mu)^2}$$
  - **P95**: 95th percentile latency (upper bound performance for 95% of requests).
  - **Success Rate (%)**: Percentage of trials returning expected HTTP status and verification outcome.

---

## 7. Resource & Storage Telemetry

The benchmark records real system resource metrics:
- **Blockchain Gas Used**: Queried directly from Hardhat JSON-RPC via `eth_getTransactionReceipt(txHash)` for all write transactions.
- **Blockchain Block Number**: Recorded per mined transaction.
- **SQLite Database File Size**: Captured immediately before and after the test run (`data/certificates.db`) to record storage expansion.

---

## 8. Output Artifact Locations

Results are saved to `benchmark/results/`:
- **`raw/benchmark_raw.csv`** (and `benchmark_raw_<timestamp>.csv`):
  Every individual trial record including iteration number, warmup flag, duration in ms, success flag, status, txHash, block number, and gas used.
- **`summary/benchmark_summary.csv`** (and `benchmark_summary_<timestamp>.csv`):
  Aggregated statistics per approach, operation, and payload tier.
- **`summary/benchmark_run.json`** (and `benchmark_run_<timestamp>.json`):
  Comprehensive JSON document containing run metadata (host OS, CPU, Node.js version, memory, initial/final SQLite storage sizes) and aggregated summaries.

---

## 9. Limitations & Fairness Constraints

1. **Local Node vs Public Network**:
   Measurements reflect a local Hardhat Ethereum node (`chain ID 31337`) with instant block automining. A public or testnet Ethereum network (e.g. Sepolia) would incur additional block propagation latencies (12–15s per block) and fluctuating gas market prices.
2. **Loopback Network Latency**:
   HTTP communication between the benchmark runner, Express backend, and Hardhat node occurs over `127.0.0.1` loopback, minimizing network transit time to focus on processing and protocol overheads.
3. **Hardware Dependence**:
   Absolute millisecond durations depend on host CPU, memory, and disk I/O performance. Relative performance ratios between Approach 1 and Approach 2 remain stable across platforms.
