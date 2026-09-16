# Certificate Verification Backend

**CNS Project 97 — Blockchain-Based Certificate Verification**
Node.js + Express + TypeScript backend API for the blockchain approach.

---

## Stage History

| Stage | Status | Description |
|-------|--------|-------------|
| Stage A | ✅ Complete | Express foundation, health endpoint, middleware, configuration |
| Stage B | ✅ Complete | SQLite, SHA-256 hashing, file storage, blockchain service, tests |
| Stage C | ✅ Complete | `POST /api/certificates` — multipart upload, SHA-256, blockchain registration, SQLite persistence |
| Stage D | ✅ Complete | `POST /api/certificates/verify` — blockchain-authoritative verification; `GET /api/certificates`, `GET /api/certificates/:id` |

---

## Purpose

This backend bridges the React frontend and the `CertificateRegistry` smart
contract on the local Hardhat blockchain. It is responsible for:

- Accepting certificate document uploads (PDF/images)
- Computing SHA-256 digests of uploaded files using Node.js built-in `crypto`
- Storing certificate documents on the local file system
- Persisting certificate metadata in a SQLite database (`node:sqlite`)
- Registering certificate hashes on-chain via ethers.js
- Verifying certificates against the blockchain by comparing SHA-256 hashes
- Revoking certificates through the smart contract (owner-only)
- Exposing a RESTful JSON API consumed by the frontend

---

## Technology Stack

| Concern               | Technology                                |
|-----------------------|-------------------------------------------|
| Runtime               | Node.js v24 (v22+ required)               |
| Framework             | Express 4                                 |
| Language              | TypeScript 5 (CommonJS target)            |
| Database              | SQLite via `node:sqlite` (Node built-in)  |
| Blockchain client     | ethers.js v6                              |
| File uploads          | Multer 2.x (prepared, API in Stage C)     |
| Hashing               | Node.js built-in `node:crypto` (SHA-256)  |
| Environment config    | dotenv                                    |
| Dev server            | tsx (watch mode)                          |
| Tests                 | Node.js built-in `node:test` runner       |

### Why `node:sqlite` instead of `better-sqlite3`?

Node.js 22.5+ ships SQLite as a built-in experimental module under `node:sqlite`.
On Node.js 24, it is production-ready and requires:

- **No external npm package**
- **No Python or C++ build toolchain** (no `node-gyp`)
- **No OS-level build tools**

`better-sqlite3` was attempted in Stage A and failed because the system's
Python installations could not be located by `node-gyp`. `node:sqlite`
eliminates that entire class of dependency problem.

---

## Prerequisites

- **Node.js** v22.5 or later (tested on v24.19.0)
- **Hardhat local blockchain node** must be running for blockchain features:
  ```bash
  cd ../blockchain
  npx hardhat node
  ```
- `CertificateRegistry` must be deployed to the local node:
  ```bash
  cd ../blockchain
  npx hardhat run scripts/deploy.ts --network localhost
  ```
  This writes `blockchain/deployments/localhost.json` which the backend reads.

---

## Installation

```bash
cd backend
npm install
```

---

## Environment Configuration

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Default values work for local development without modification:

| Variable                     | Default                                            | Description                          |
|------------------------------|----------------------------------------------------|--------------------------------------|
| `PORT`                       | `3001`                                             | HTTP server port                     |
| `BLOCKCHAIN_RPC_URL`         | `http://127.0.0.1:8545`                            | Local Hardhat node JSON-RPC URL      |
| `BLOCKCHAIN_DEPLOYMENT_FILE` | `../blockchain/deployments/localhost.json`         | Deployment artifact path             |
| `UPLOAD_DIRECTORY`           | `./uploads/certificates`                          | Certificate file storage directory   |
| `DATABASE_FILE`              | `./data/certificates.db`                          | SQLite database file path            |
| `JWT_SECRET`                 | *(Required)*                                       | Secret key for signing HS256 JWTs    |
| `JWT_EXPIRES_IN`             | `8h`                                               | JWT validity window (e.g. 15m, 8h)   |
| `INITIAL_ADMIN_USERNAME`     | `admin`                                            | Bootstrap admin username             |
| `INITIAL_ADMIN_PASSWORD`     | *(Required)*                                       | Bootstrap admin password             |
| `INITIAL_ADMIN_EMAIL`        | `admin@example.com`                                | Bootstrap admin email                |

---

## Running

### Development (hot-reload)

```bash
npm run dev
```

### Type Checking

```bash
npm run typecheck
```

### Production Build

```bash
npm run build
```

### Production Start (after build)

```bash
npm start
```

---

## Testing

Tests use the Node.js built-in `node:test` runner — no testing framework to install.

### Run all tests

```bash
npm test
```

> **Note:** The blockchain connectivity test requires the Hardhat node to be running.
> If the node is not running, only that one test will fail with a clear message.

### Run individual test suites

```bash
npm run test:hashing      # SHA-256 hashing service (7 tests)
npm run test:storage      # Certificate file storage (7 tests)
npm run test:database     # SQLite database layer (6 tests)
npm run test:blockchain   # Artifact loader + blockchain connectivity (5 tests)
```

---

## API Endpoints

### Currently Implemented

| Method | Path                       | Description                                      |
|--------|----------------------------|--------------------------------------------------|
| GET    | `/api/health`              | Backend health check                             |
| POST   | `/api/auth/login`          | Authenticate user and issue signed HS256 JWT     |
| POST   | `/api/certificates`        | Upload, hash, and register a certificate         |
| POST   | `/api/certificates/verify` | Verify certificate hash against blockchain state |
| POST   | `/api/certificates/revoke` | Revoke a registered certificate                  |
| GET    | `/api/certificates`        | List all certificates with pagination            |
| GET    | `/api/certificates/:id`    | Get single certificate metadata & chain status   |

---

## Stage B Infrastructure

### SQLite Database (`src/database/`)

- **`db.ts`** — `DatabaseSync` singleton wrapper. Initializes WAL mode and
  foreign key enforcement. `initializeDatabase()` is called at server startup.
- **`schema.ts`** — Certificate table DDL and index definitions (all idempotent
  with `IF NOT EXISTS`). Uses SQLite `STRICT` mode for type safety.

**Database schema — `certificates` table:**

```sql
certificates (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  certificate_id   TEXT    NOT NULL UNIQUE,      -- on-chain key
  original_filename TEXT   NOT NULL,             -- original upload name (metadata)
  stored_filename   TEXT   NOT NULL,             -- UUID-based disk filename
  mime_type         TEXT   NOT NULL,
  file_size_bytes   INTEGER NOT NULL,
  sha256_hex        TEXT   NOT NULL,             -- hex digest used on-chain
  issuer_address    TEXT   NOT NULL DEFAULT '',  -- Ethereum address
  tx_hash           TEXT   NOT NULL DEFAULT '',  -- blockchain tx reference
  block_number      INTEGER NOT NULL DEFAULT 0,
  is_revoked        INTEGER NOT NULL DEFAULT 0,  -- local cache of on-chain state
  registered_at     TEXT   NOT NULL DEFAULT (strftime(...)),
  revoked_at        TEXT,
  created_at        TEXT   NOT NULL DEFAULT (strftime(...)),
  updated_at        TEXT   NOT NULL DEFAULT (strftime(...))
) STRICT
```

Indexes: `sha256_hex`, `issuer_address`, `is_revoked`.

### SHA-256 Hashing (`src/services/hashing/hashingService.ts`)

Uses only `node:crypto`. No external packages.

- `hashBuffer(data)` — Hash a `Buffer` or `Uint8Array`
- `hashFile(filePath)` — Hash a file by path (async)
- `hashString(text)` — Hash a UTF-8 string (primarily for tests)

All functions return `{ hex: "0x...", hexRaw: "...", byteLength }`.

The `hex` field (`0x` + 64 hex chars) matches the `bytes32` type expected
by Solidity and ethers.js — no conversion needed.

### Certificate File Storage (`src/services/storage/storageService.ts`)

- Stores files with UUID-based filenames (preserves original extension)
- Validates that resolved path stays inside `UPLOAD_DIRECTORY` (path traversal protection)
- Accepts only alphanumeric extensions ≤10 chars
- Returns `StoredFile` metadata (storedFilename, storedPath, originalFilename, mimeType, sizeBytes)
- `ensureUploadDirectory()` creates the directory if absent

### Deployment Artifact Loader (`src/services/blockchain/artifactLoader.ts`)

Reads `blockchain/deployments/localhost.json` at runtime. Never hard-codes
address or ABI. Resolves the `artifactPath` field (relative to the deployment
file) to load the Hardhat-compiled ABI from `blockchain/artifacts/`.

Returns `ContractArtifact`:
```typescript
{ address, abi, contractName, chainId, deployer, deployedAt }
```

### ethers.js Blockchain Service (`src/services/blockchain/blockchainService.ts`)

- `initializeBlockchainService()` — loads artifact, creates `JsonRpcProvider` and
  read-only `Contract` instance
- `getProvider()` — returns the provider
- `getContract()` — returns the read-only contract (for `verifyCertificate`)
- `getOwnerContract()` — returns signer-backed contract (Stage C+, requires
  `OWNER_PRIVATE_KEY` env var)
- `checkBlockchainConnectivity()` — async check: block number, chain ID, contract
  code presence

---

## Project Structure (after Stage B)

```
backend/
├── src/
│   ├── config/
│   │   └── env.ts                  # Centralised environment variables
│   ├── database/
│   │   ├── db.ts                   # node:sqlite DatabaseSync singleton
│   │   └── schema.ts               # Certificate table DDL + indexes
│   ├── middleware/
│   │   ├── errorHandler.ts         # JSON error handler
│   │   └── notFound.ts             # 404 catch-all
│   ├── routes/
│   │   ├── health.ts               # GET /api/health
│   │   └── index.ts                # Central API router
│   ├── services/
│   │   ├── blockchain/
│   │   │   ├── artifactLoader.ts   # Deployment artifact + ABI loader
│   │   │   └── blockchainService.ts # ethers.js provider + contract
│   │   ├── hashing/
│   │   │   └── hashingService.ts   # SHA-256 hashing (node:crypto)
│   │   └── storage/
│   │       └── storageService.ts   # Certificate file storage
│   ├── controllers/
│   │   └── certificateController.ts # HTTP adapters for all cert endpoints
│   ├── middleware/
│   │   └── upload.ts               # Multer config (memoryStorage, 10 MB limit)
│   ├── routes/
│   │   ├── index.ts                # Central API router
│   │   ├── health.ts
│   │   └── certificates.ts         # Certificate route definitions
│   ├── app.ts                      # Express app factory
│   └── server.ts                   # Process entry point + startup init
├── tests/
│   ├── hashing.test.ts             # 7 tests — SHA-256 service
│   ├── storage.test.ts             # 7 tests — file storage
│   ├── database.test.ts            # 6 tests — SQLite layer
│   ├── blockchain.test.ts          # 5 tests — artifact loader + connectivity
│   ├── registration.test.ts        # 24 tests — Stage C registration workflow
│   └── verification.test.ts        # 14 tests — Stage D verification workflow
├── uploads/
│   └── certificates/               # Runtime certificate file storage
├── data/                           # SQLite database files (runtime)
├── dist/                           # TypeScript build output (gitignored)
├── .env.example                    # Environment template (committed)
├── .gitignore
├── package.json
├── tsconfig.json
└── README.md
```

---

## Architecture

```
Frontend (React + Vite)  ← future stage
       │  HTTP / JSON / Multipart
       ▼
Backend (Node.js + Express + TypeScript)
  ├── hashingService     — node:crypto SHA-256
  ├── storageService     — local file system (UUID filenames)
  ├── db (node:sqlite)   — certificate metadata persistence
  └── blockchainService  — ethers.js v6 contract interaction
            │
            ▼
    CertificateRegistry.sol
            │
            ▼
    Hardhat local node  (http://127.0.0.1:8545)
```

---

## API Endpoints

### User Authentication & Login — `POST /api/auth/login`

Authenticates a user via username/password and issues a cryptographically signed HS256 JWT.

**Request:** `Content-Type: application/json`

```json
{
  "username": "admin",
  "password": "change-me-immediately"
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `username` | string | Yes | Non-empty username |
| `password` | string | Yes | Non-empty plaintext password |

**Success Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": 1,
      "username": "admin",
      "email": "admin@example.com",
      "role": "ADMIN",
      "isActive": true
    }
  }
}
```

**Failure Response (401 Unauthorized):**
```json
{
  "success": false,
  "error": "Invalid username or password."
}
```

#### JWT Authentication Flow

```
Client                             Backend (Node.js native)
  │                                           │
  ├─── POST /api/auth/login ─────────────────►│
  │    { username, password }                 │ 1. Validate fields
  │                                           │ 2. Fetch user from SQLite
  │                                           │ 3. Check is_active == 1
  │                                           │ 4. Verify password with scrypt
  │                                           │ 5. Sign payload using native HMAC-SHA256
  │◄── 200 OK { token, user } ────────────────┤
```

#### JWT Structure & Claims

Issued tokens conform to the standard compact JWT format (`header.payload.signature` in `base64url`):
- **Header**: `{"alg": "HS256", "typ": "JWT"}`
- **Payload**:
  - `sub`: User ID (numeric SQLite primary key)
  - `username`: User account name
  - `role`: One of `"ADMIN"`, `"ISSUER"`, or `"VERIFIER"`
  - `iat`: Timestamp in seconds when issued
  - `exp`: Timestamp in seconds when token expires (based on `JWT_EXPIRES_IN`, default 8h)

#### Security Notes

- **Zero External JWT Dependencies**: Built entirely with Node.js native `node:crypto` (`createHmac`, `timingSafeEqual`, `scrypt`).
- **Timing Attack Mitigation**: Constant-time signature comparison using `crypto.timingSafeEqual`.
- **Enumeration Defense**: Missing user, password mismatch, or inactive account status all return the identical generic error `Invalid username or password.` with HTTP 401.
- **Data Protection**: Neither password hashes, salts, private keys, nor JWT secrets are ever leaked in responses or logs.

---

### Certificate Registration — `POST /api/certificates`

Registers a new certificate on-chain.

**Request:** `Content-Type: multipart/form-data`

| Field | Type | Required |
|---|---|---|
| `certificateId` | text | Yes |
| `certificate` | file (PDF/PNG/JPEG/WebP, max 10 MB) | Yes |

**Response (201):**
```json
{
  "success": true,
  "data": { "certificateId": "...", "sha256Hex": "0x...", "txHash": "0x...", "blockNumber": 1, "issuerAddress": "0x...", "registeredAt": "..." }
}
```

---

### Certificate Verification — `POST /api/certificates/verify` _(Stage D)_

Verifies a certificate against the **blockchain**. This is a read-only operation.
The submitted file's SHA-256 hash is computed and compared against the on-chain registration.
**The blockchain is authoritative — SQLite is not used for validity determination.**

**Request:** `Content-Type: multipart/form-data`

| Field | Type | Required |
|---|---|---|
| `certificateId` | text | Yes |
| `certificate` | file (PDF/PNG/JPEG/WebP, max 10 MB) | Yes |

**The uploaded file is processed strictly in memory and is never stored permanently.**

**Response (200):**
```json
{
  "success": true,
  "data": {
    "certificateId": "CERT-001",
    "status": "VALID",
    "hashMatches": true,
    "revoked": false,
    "exists": true,
    "submittedHash": "0x...",
    "issuerAddress": "0x...",
    "registeredAt": "2026-09-16T07:15:46.000Z"
  }
}
```

#### The Four Verification States

| Status | Meaning | Blockchain Conditions |
|---|---|---|
| **VALID** | Certificate is authentic and not revoked | `exists=true`, `hashMatches=true`, `revoked=false` |
| **TAMPERED** | Certificate content has been modified since registration | `exists=true`, `hashMatches=false` |
| **REVOKED** | Certificate was valid but has been revoked by the issuer | `exists=true`, `hashMatches=true`, `revoked=true` |
| **NOT_FOUND** | No certificate with this ID exists on-chain | `exists=false` |

> **Important:** If the blockchain node is **unavailable** (RPC error, connection refused), the API returns HTTP 500 with a clear infrastructure error. A node outage **never** produces a `NOT_FOUND` response. `NOT_FOUND` means the blockchain was successfully queried and reported the certificate does not exist.

---

### Certificate Inspection — `GET /api/certificates/:id` _(Stage D)_

Retrieves certificate metadata and blockchain status for a given certificate ID.

The response clearly distinguishes:
- **`blockchain`** — authoritative on-chain state (exists, revoked, issuerAddress, registeredAt)
- **`local`** — SQLite metadata (originalFilename, sha256Hex, txHash, etc.)

**No raw filesystem paths are exposed.**

**Response (200):**
```json
{
  "success": true,
  "data": {
    "certificateId": "CERT-001",
    "blockchain": { "exists": true, "revoked": false, "issuerAddress": "0x...", "registeredAt": "..." },
    "local": { "originalFilename": "degree.pdf", "sha256Hex": "0x...", "txHash": "0x...", "blockNumber": 1, ... }
  }
}
```

---

### Certificate Listing — `GET /api/certificates` _(Stage D)_

Lists locally registered certificates from SQLite (does not call the blockchain).

Supports `?limit=N&offset=M` for pagination (default: limit=50).

**Response (200):**
```json
{
  "success": true,
  "data": {
    "certificates": [ { "certificateId": "...", "sha256Hex": "0x...", ... } ],
    "total": 2
  }
}
```

---

## Running Tests

### All tests (sequential, isolated processes)
```bash
npm test
```

### Individual test suites
```bash
npm run test:hashing        # 7 tests  — SHA-256 hashing
npm run test:storage        # 7 tests  — File storage
npm run test:database       # 6 tests  — SQLite layer
npm run test:blockchain     # 5 tests  — Artifact loader + connectivity
npm run test:registration   # 17 tests — Registration workflow
npm run test:verification   # 5 tests  — Verification workflow
npm run test:password       # 18 tests — scrypt password hashing
npm run test:authFoundation # 36 tests — Auth foundation (users, audit, env, admin)
npm run test:jwt            # 21 tests — Native HS256 JWT service
npm run test:login          # 14 tests — POST /api/auth/login endpoint
```

### Blockchain smart-contract tests (no backend involved)
```bash
cd ../blockchain
npx hardhat test
```

### Expected totals
| Suite | Tests |
|---|---|
| test:hashing | 7/7 |
| test:storage | 7/7 |
| test:database | 6/6 |
| test:blockchain | 5/5 |
| test:registration | 17/17 |
| test:verification | 5/5 |
| test:password | 18/18 |
| test:authFoundation | 36/36 |
| test:jwt | 21/21 |
| test:login | 14/14 |
| **Total backend** | **136/136** |
| hardhat test | 13/13 |

---

## Blockchain-Authoritative Verification

The verification workflow never trusts local SQLite for certificate validity:

```
Uploaded file (multipart/form-data)
         │
         ▼ (Multer memoryStorage — never written to disk)
  SHA-256 hash computed from buffer bytes
         │
         ▼
  verifyCertificate(certificateId, sha256Hash)
  [read-only contract call — no transaction, no gas, no private key]
         │
         ▼
  Blockchain state interpretation
    NOT_FOUND / TAMPERED / REVOKED / VALID
         │
         ▼
  HTTP 200 with explicit status
```

SQLite provides supplementary metadata (filename, blockNumber, createdAt) for the
query endpoints but is **never** the basis for a verification status decision.

