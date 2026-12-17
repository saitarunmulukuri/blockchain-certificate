@echo off
setlocal enabledelayedexpansion

:: ============================================================
:: START_PROJECT.bat
:: CNS Project 97 — Blockchain-Based Certificate Verification
::
:: Reliable one-click Windows launcher for development environment:
::   1. Hardhat local node (port 8545) — separate titled window
::   2. CertificateRegistry deployment  — executes via existing deploy.ts
::   3. Backend / Express (port 3001)  — separate titled window
::   4. Frontend / Vite (port 5173)    — separate titled window
::   5. Verified browser launch at http://localhost:5173/
::
:: Window Titles:
::   "CNS Project - Blockchain"
::   "CNS Project - Backend"
::   "CNS Project - Frontend"
:: ============================================================

:: ── Determine project root from script location ─────────────
set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"

echo.
echo ============================================================
echo  CNS Project 97 — Blockchain Certificate System Launcher
echo ============================================================
echo  Project Root: %ROOT%
echo.

:: ── Guard: Required CLI tools in PATH ─────────────────────────
where node >nul 2>&1
if !errorlevel! neq 0 (
    echo [ERROR] 'node' was not found in PATH.
    echo         Please install Node.js v20+ and ensure it is in PATH.
    goto :error_exit
)

where npm >nul 2>&1
if !errorlevel! neq 0 (
    echo [ERROR] 'npm' was not found in PATH.
    echo         Please ensure npm is available in your PATH.
    goto :error_exit
)

where npx >nul 2>&1
if !errorlevel! neq 0 (
    echo [ERROR] 'npx' was not found in PATH.
    echo         Please ensure npx is available in your PATH.
    goto :error_exit
)

where curl >nul 2>&1
if !errorlevel! neq 0 (
    echo [ERROR] 'curl' was not found in PATH.
    echo         Windows curl is required for service health verification.
    goto :error_exit
)

:: ── Guard: node_modules directories present? ──────────────────
if not exist "%ROOT%\blockchain\node_modules" (
    echo [ERROR] blockchain\node_modules not found.
    echo         Run: cd blockchain ^& npm install
    goto :error_exit
)

if not exist "%ROOT%\backend\node_modules" (
    echo [ERROR] backend\node_modules not found.
    echo         Run: cd backend ^& npm install
    goto :error_exit
)

if not exist "%ROOT%\frontend\node_modules" (
    echo [ERROR] frontend\node_modules not found.
    echo         Run: cd frontend ^& npm install
    goto :error_exit
)

:: ── Guard: backend .env file present? ─────────────────────────
if not exist "%ROOT%\backend\.env" (
    echo [ERROR] backend\.env not found.
    echo         Copy backend\.env.example to backend\.env and configure it.
    goto :error_exit
)

:: ============================================================
:: STEP 1 — Hardhat Local Node (Port 8545)
:: ============================================================
echo [1/4] Checking Hardhat local node...
set "HARDHAT_REUSED=0"

netstat -ano 2>nul | findstr /R ":8545\>" | findstr "LISTENING" >nul 2>&1
if !errorlevel!==0 (
    :: Port 8545 is listening. Determine if it is our Hardhat node on chain 31337
    curl -s -m 2 -X POST -H "Content-Type: application/json" -d "{\"jsonrpc\":\"2.0\",\"method\":\"eth_chainId\",\"params\":[],\"id\":1}" http://127.0.0.1:8545 | findstr "0x7a69" >nul 2>&1
    if !errorlevel!==0 (
        echo      Port 8545 is already running project Hardhat node [reusing].
        set "HARDHAT_REUSED=1"
        goto :hardhat_ready
    ) else (
        echo [ERROR] Port 8545 is in use by an unrecognized or incompatible process.
        echo         Expected Hardhat node with chain ID 31337.
        echo         Please stop the conflicting process or free port 8545.
        goto :error_exit
    )
)

echo      Starting Hardhat node in a new window...
start "CNS Project - Blockchain" /D "%ROOT%\blockchain" cmd /k "title CNS Project - Blockchain && npx hardhat node"

echo      Waiting for Hardhat JSON-RPC on port 8545...
set /a WAIT_COUNT=0
:wait_hardhat
ping 127.0.0.1 -n 2 >nul
set /a WAIT_COUNT+=1
curl -s -m 2 -X POST -H "Content-Type: application/json" -d "{\"jsonrpc\":\"2.0\",\"method\":\"eth_chainId\",\"params\":[],\"id\":1}" http://127.0.0.1:8545 | findstr "0x7a69" >nul 2>&1
if !errorlevel!==0 goto :hardhat_ready
if !WAIT_COUNT! geq 30 (
    echo.
    echo [ERROR] Hardhat node failed to become ready on port 8545 within 30 seconds.
    echo         Check the "CNS Project - Blockchain" window for errors.
    goto :error_exit
)
goto :wait_hardhat

:hardhat_ready
echo      Hardhat node is active and accepting connections.

:: ============================================================
:: STEP 2 — Deploy CertificateRegistry Contract
:: ============================================================
echo.
echo [2/4] Checking contract deployment on localhost chain...

node "%ROOT%\blockchain\scripts\check-deployment.cjs" >nul 2>&1
if !errorlevel!==0 (
    echo      Valid CertificateRegistry deployment verified on current chain [reusing].
    goto :skip_deploy
)

echo      No valid deployment on current chain. Deploying CertificateRegistry...
cd /d "%ROOT%\blockchain"
call npx hardhat run scripts/deploy.ts --network localhost
if !errorlevel! neq 0 (
    echo.
    echo [ERROR] Contract deployment failed with exit code !errorlevel!.
    echo         Check that the Hardhat node is running and accessible at http://127.0.0.1:8545.
    cd /d "%ROOT%"
    goto :error_exit
)

if not exist "%ROOT%\blockchain\deployments\localhost.json" (
    echo.
    echo [ERROR] Deployment artifact not found: blockchain\deployments\localhost.json
    cd /d "%ROOT%"
    goto :error_exit
)

echo      Contract deployed successfully.
echo      Artifact: blockchain\deployments\localhost.json
cd /d "%ROOT%"

:skip_deploy

:: ============================================================
:: STEP 3 — Backend Service (Port 3001)
:: ============================================================
echo.
echo [3/4] Checking backend service...

netstat -ano 2>nul | findstr /R ":3001\>" | findstr "LISTENING" >nul 2>&1
if !errorlevel!==0 (
    curl -s -m 2 http://127.0.0.1:3001/api/health | findstr "Certificate Verification Backend" >nul 2>&1
    if !errorlevel!==0 (
        echo      Port 3001 is already running project Backend [reusing].
        goto :skip_backend
    ) else (
        echo [ERROR] Port 3001 is in use by an unrecognized or incompatible process.
        echo         Expected Certificate Verification Backend on http://127.0.0.1:3001/api/health.
        echo         Please stop the conflicting process or free port 3001.
        goto :error_exit
    )
)

echo      Starting Backend in a new window...
start "CNS Project - Backend" /D "%ROOT%\backend" cmd /k "title CNS Project - Backend && npm run dev"

echo      Waiting for Backend API on port 3001...
set /a WAIT_COUNT=0
:wait_backend
ping 127.0.0.1 -n 2 >nul
set /a WAIT_COUNT+=1
curl -s -m 2 http://127.0.0.1:3001/api/health | findstr "Certificate Verification Backend" >nul 2>&1
if !errorlevel!==0 goto :backend_ready
if !WAIT_COUNT! geq 30 (
    echo.
    echo [ERROR] Backend failed to start or respond on port 3001 within 30 seconds.
    echo         Check the "CNS Project - Backend" window for errors.
    goto :error_exit
)
goto :wait_backend

:backend_ready
echo      Backend is ready and responding at http://127.0.0.1:3001/api/health.

:skip_backend

:: ============================================================
:: STEP 4 — Frontend Service (Port 5173)
:: ============================================================
echo.
echo [4/4] Checking frontend service...

netstat -ano 2>nul | findstr /R ":5173\>" | findstr "LISTENING" >nul 2>&1
if !errorlevel!==0 (
    curl -s -m 2 http://localhost:5173/ | findstr "CertVerify" >nul 2>&1
    if !errorlevel!==0 (
        echo      Port 5173 is already running project Frontend [reusing].
        goto :skip_frontend
    ) else (
        echo [ERROR] Port 5173 is in use by an unrecognized or incompatible process.
        echo         Expected CertVerify Frontend on http://localhost:5173/.
        echo         Please stop the conflicting process or free port 5173.
        goto :error_exit
    )
)

echo      Starting Frontend in a new window...
start "CNS Project - Frontend" /D "%ROOT%\frontend" cmd /k "title CNS Project - Frontend && npm run dev"

echo      Waiting for Frontend on port 5173...
set /a WAIT_COUNT=0
:wait_frontend
ping 127.0.0.1 -n 2 >nul
set /a WAIT_COUNT+=1
curl -s -m 2 http://localhost:5173/ | findstr "CertVerify" >nul 2>&1
if !errorlevel!==0 goto :frontend_ready
if !WAIT_COUNT! geq 30 (
    echo.
    echo [ERROR] Frontend failed to start or respond on port 5173 within 30 seconds.
    echo         Check the "CNS Project - Frontend" window for errors.
    goto :error_exit
)
goto :wait_frontend

:frontend_ready
echo      Frontend is ready and responding at http://localhost:5173/.

:skip_frontend

:: ============================================================
:: STEP 5 — Open Browser
:: ============================================================
echo.
echo Opening browser at http://localhost:5173/ ...
start "" "http://localhost:5173/"

echo.
echo ============================================================
echo  All CNS Project services are running!
echo.
echo  Blockchain RPC : http://127.0.0.1:8545
echo  Backend API    : http://127.0.0.1:3001
echo  Frontend App   : http://localhost:5173
echo.
echo  To stop all services run: STOP_PROJECT.bat
echo ============================================================
echo.
if "%~1" neq "--no-pause" (
    echo Press any key to close this launcher window...
    pause >nul
)
goto :end

:error_exit
echo.
echo ============================================================
echo  [FAILED] START_PROJECT could not complete.
echo ============================================================
echo.
if "%~1" neq "--no-pause" pause
exit /b 1

:end
endlocal
