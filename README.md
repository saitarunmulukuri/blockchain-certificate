# CNS Project 97: Blockchain-Based Certificate Verification

Authoritative, tamper-evident certificate issuance and verification leveraging a local Ethereum smart contract, cryptographic hashing, and secure off-chain storage.

---

## 1. Project Overview & Objective

This repository implements **Approach 1 (Blockchain-Based Certificate Verification)** for Cryptography and Network Security (CNS) PBL. 

### Core Architecture & Philosophy:
1. **The Blockchain is Authoritative**: Validity, tamper-evidence, and revocation states are determined strictly by reading the smart contract on the blockchain.
2. **SQLite is Off-Chain Cache/Metadata**: SQLite stores metadata and file indexing. SQLite **never** overrides or fakes blockchain verification status.
3. **Certificates Remain Off-Chain**: The raw certificate document is never stored on-chain. Only its cryptographic **SHA-256 digest** and status metadata are anchored on the blockchain.
4. **Custodial Backend Architecture**: The backend acts as a custodian/relayer for blockchain transactions. End users interact via JWT-authenticated REST APIs; the backend securely signs transactions using the configured relayer private key. `OWNER_PRIVATE_KEY` and `JWT_SECRET` are strictly backend-only.

---

## 2. Technology Stack

- **Frontend**:
  - React 18, Vite, TypeScript
  - React Router v7
  - Tailwind CSS + shadcn/ui
  - Lucide icons
- **Backend**:
  - Node.js 22+, Express, TypeScript
  - Native `node:sqlite` (`DatabaseSync`)
  - Node.js native `crypto` (`scrypt` password hashing, timing-safe HMAC-SHA256 JWT)
  - Multer for secure multipart certificate uploads
- **Blockchain**:
  - Solidity 0.8.34 (`CertificateRegistry.sol`)
  - OpenZeppelin `Ownable`
  - Hardhat 3 (local JSON-RPC network at `http://127.0.0.1:8545`)
  - ethers.js v6
- **Storage**:
  - Local off-chain file storage (`backend/uploads/certificates/`)

---

## 3. Cryptographic & Lifecycle Workflows

### A. Certificate Registration
```
Issuer (Web UI)
    ↓ POST /api/certificates (multipart/form-data)
Backend (Authenticated as ISSUER / ADMIN)
    ↓ Compute SHA-256 digest of uploaded file bytes
    ↓ Store original file off-chain
    ↓ Execute smart contract: CertificateRegistry.registerCertificate(certId, sha256Hex)
    ↓ Wait for transaction receipt & verify emit CertificateRegistered
    ↓ Persist local metadata record in SQLite
    ↓ Return transaction hash, block number, and digest to client
```

### B. Certificate Verification (Authoritative Blockchain Read)
```
Verifier (Web UI)
    ↓ POST /api/certificates/verify (certificateId + uploaded file)
Backend (Authenticated as VERIFIER / ISSUER / ADMIN)
    ↓ Compute SHA-256 digest of submitted file bytes
    ↓ Query smart contract: CertificateRegistry.verifyCertificate(certId)
    ↓ Smart contract returns: (exists, storedHash, isRevoked, issuer, timestamp)
    ↓ Compare submitted SHA-256 with stored blockchain hash:
        - If NOT exists:              → NOT_FOUND
        - If exists & hash match:
            - If NOT revoked:         → VALID
            - If revoked:             → REVOKED
        - If exists & hash mismatch:  → TAMPERED
    ↓ Log verification attempt in verification_logs table
    ↓ Return authoritative result (zero database reliance for validity)
```

### C. Certificate Revocation
```
Issuer / Admin (Web UI)
    ↓ POST /api/certificates/:id/revoke
Backend (Enforce RBAC: ADMIN or certificate ISSUER)
    ↓ Execute smart contract: CertificateRegistry.revokeCertificate(certId)
    ↓ Wait for transaction confirmation & CertificateRevoked event
    ↓ Sync local SQLite cache (is_revoked = 1, revoked_at = timestamp)
    ↓ Return confirmation
```

---

## 4. Ephemeral Chain Reset & Consistency

Local Hardhat nodes are ephemeral: restarting the node generates a fresh blockchain state where previously deployed contracts and records vanish.

### How the System Prevents Inconsistency:
1. **Launcher Contract Bytecode Verification**: `START_PROJECT.bat` invokes `blockchain/scripts/check-deployment.cjs` via `eth_getCode`. If the contract bytecode is missing (fresh chain), it automatically deploys `CertificateRegistry.sol` and writes `blockchain/deployments/localhost.json`. If valid, it preserves the existing deployment without duplicate contracts.
2. **No Fake "Active" Status**: When SQLite has a cached record from a previous chain session, but the active blockchain returns `exists: false`, the API returns `chainStatus: "NOT_ON_CURRENT_CHAIN"`.
3. **Frontend Awareness**: The Certificate Detail page detects `exists === false` and clearly alerts the user: *"Not present on current local blockchain (Chain was reset or certificate issued on a different deployment)"*, preventing any misleading "Active" claims.

---

## 5. Roles & Access Control (RBAC)

| Capability | ADMIN | ISSUER | VERIFIER |
| :--- | :---: | :---: | :---: |
| System Dashboard & Global Stats | Yes | Scoped | Scoped |
| Register Certificate | Yes | Yes | No |
| Revoke Certificate | Yes (Any) | Yes (Own Only) | No |
| Verify Certificate Document | Yes | Yes | Yes |
| View Verification Logs | System-Wide | Own | Own |
| View Activity Feed | System-Wide | Scoped | Verification Only |
| User Management (`/api/admin/users`) | Yes | No | No |

---

## 6. API Endpoints Reference

### Authentication
- `POST /api/auth/login`: Authenticate with username & password; returns HS256 JWT.
- `GET /api/auth/me`: Current user session and role.

### User Management (Admin Only)
- `GET /api/admin/users`: List all registered users.
- `POST /api/admin/users`: Create new `ISSUER` or `VERIFIER` user with validated username, email, and scrypt-hashed password.
- `PATCH /api/admin/users/:id/status`: Toggle user account active/inactive state (prevents self-deactivation and last admin deactivation).

### Certificate Operations
- `GET /api/certificates`: Paginated certificate list.
- `GET /api/certificates/:id`: Detailed record combining SQLite cache and live on-chain check (`chainStatus`).
- `POST /api/certificates`: Register new certificate (multipart with `certificate` file field).
- `POST /api/certificates/verify`: Authoritative verification against blockchain (multipart with `certificate` file field).
- `POST /api/certificates/:id/revoke`: Revoke certificate on blockchain.

### Activity & Audit Logs
- `GET /api/activity`: Unified audit timeline (registrations, revocations, verifications) with role-based scoping.
- `GET /api/verification-logs`: Verification audit trail with outcome, submitted hash, and timestamp.
- `GET /api/dashboard/stats`: Real aggregated metrics (total registered, active, revoked, issuers, verifiers).

---

## 7. Starting & Stopping the Project

### Starting Development Services
Double-click `START_PROJECT.bat` or run:
```cmd
START_PROJECT.bat
```
The launcher automatically:
1. Validates prerequisites (Node.js, npm, npx, curl, backend `.env`).
2. Checks port 8545; starts Hardhat local node if not active.
3. Tests deployed contract bytecode on the chain; deploys `CertificateRegistry` if fresh/missing.
4. Checks port 3001; starts Express backend if not active.
5. Checks port 5173; starts Vite frontend if not active.
6. Opens `http://localhost:5173` in your default browser.

### Stopping Development Services
Double-click `STOP_PROJECT.bat` or run:
```cmd
STOP_PROJECT.bat
```
Safely terminates titled console windows and checks listening ports (5173, 3001, 8545) with protocol verification to never kill unrelated processes.

---

## 8. Running Automated Tests

### Smart Contract Tests (Hardhat / Mocha)
```cmd
cd blockchain
npx hardhat test
```
*Result: 13/13 passing tests (access control, duplicates, registration, verification, revocation).*

### Backend Tests (Node native test runner)
```cmd
cd backend
npm test
```
*Runs all 15 test suites: hashing, storage, database, blockchain, registration, verification, password, auth, jwt, login, rbac, revoke, usermanagement, activity, consistency.*

### Live End-to-End & Chain Reset Suite
Ensure Hardhat node is running (`START_PROJECT.bat` or `npx hardhat node`), then:
```cmd
cd backend
npm run test:e2e
```
*Result: 12/12 passing steps executing complete live lifecycle, role boundaries, blockchain mutations, audit feeds, and stale chain recovery.*

### Frontend Production Build & Typecheck
```cmd
cd frontend
npm run typecheck
npm run build
```
*Result: 0 errors; production bundle built cleanly.*
