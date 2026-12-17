@echo off
setlocal enabledelayedexpansion

:: ============================================================
:: STOP_PROJECT.bat
:: CNS Project 97 — Blockchain-Based Certificate Verification
::
:: Reliably stops development services started by this project:
::   - Frontend (Vite, port 5173)
::   - Backend (Express / tsx, port 3001)
::   - Hardhat local node (port 8545)
::
:: Safety guarantee:
::   1. Targets project-specific window titles.
::   2. Fallback port-level cleanup ONLY terminates processes
::      verified to match this project's services.
::   3. Never blindly kills all node.exe or unrelated processes.
::   4. Verifies ports are actually stopped before claiming success.
:: ============================================================

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"

echo.
echo ============================================================
echo  CNS Project 97 — Stopping Development Services
echo ============================================================
echo.

:: ── STEP 1: Terminate titled console windows ─────────────────
echo [1/3] Closing titled project console windows...

taskkill /FI "WINDOWTITLE eq CNS Project - Frontend*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq CNS Project - Backend*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq CNS Project - Blockchain*" /T /F >nul 2>&1

:: Also kill legacy window titles if any exist from older launcher versions
taskkill /FI "WINDOWTITLE eq CertVerify - Frontend*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq CertVerify - Backend*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq CertVerify - Hardhat Node*" /T /F >nul 2>&1

:: Pause briefly for process tree teardown
ping 127.0.0.1 -n 2 >nul

:: ── STEP 2: Protocol-verified port cleanup ───────────────────
echo [2/3] Checking listening ports for remaining project processes...

:: Check Port 5173 - Frontend
netstat -ano 2>nul | findstr /R ":5173\>" | findstr "LISTENING" >nul 2>&1
if !errorlevel!==0 (
    curl -s -m 2 http://localhost:5173/ | findstr "CertVerify" >nul 2>&1
    if !errorlevel!==0 (
        echo      Terminating verified Frontend process on port 5173...
        for /f "tokens=5" %%p in ('netstat -ano 2^>nul ^| findstr /R ":5173\>" ^| findstr "LISTENING"') do (
            taskkill /PID %%p /T /F >nul 2>&1
        )
    ) else (
        echo      [INFO] Port 5173 is occupied by an external/unrelated process; leaving untouched.
    )
)

:: Check Port 3001 - Backend
netstat -ano 2>nul | findstr /R ":3001\>" | findstr "LISTENING" >nul 2>&1
if !errorlevel!==0 (
    curl -s -m 2 http://127.0.0.1:3001/api/health | findstr "Certificate Verification Backend" >nul 2>&1
    if !errorlevel!==0 (
        echo      Terminating verified Backend process on port 3001...
        for /f "tokens=5" %%p in ('netstat -ano 2^>nul ^| findstr /R ":3001\>" ^| findstr "LISTENING"') do (
            taskkill /PID %%p /T /F >nul 2>&1
        )
    ) else (
        echo      [INFO] Port 3001 is occupied by an external/unrelated process; leaving untouched.
    )
)

:: Check Port 8545 - Hardhat
netstat -ano 2>nul | findstr /R ":8545\>" | findstr "LISTENING" >nul 2>&1
if !errorlevel!==0 (
    curl -s -m 2 -X POST -H "Content-Type: application/json" -d "{\"jsonrpc\":\"2.0\",\"method\":\"eth_chainId\",\"params\":[],\"id\":1}" http://127.0.0.1:8545 | findstr "0x7a69" >nul 2>&1
    if !errorlevel!==0 (
        echo      Terminating verified Hardhat node on port 8545...
        for /f "tokens=5" %%p in ('netstat -ano 2^>nul ^| findstr /R ":8545\>" ^| findstr "LISTENING"') do (
            taskkill /PID %%p /T /F >nul 2>&1
        )
    ) else (
        echo      [INFO] Port 8545 is occupied by an external/unrelated process; leaving untouched.
    )
)

:: Pause briefly for OS socket cleanup
ping 127.0.0.1 -n 2 >nul

:: ── STEP 3: Verification ──────────────────────────────────────
echo [3/3] Verifying project services have stopped...
set "STOP_FAILED=0"

curl -s -m 2 http://localhost:5173/ | findstr "CertVerify" >nul 2>&1
if !errorlevel!==0 (
    echo [ERROR] Frontend is still running on port 5173.
    set "STOP_FAILED=1"
) else (
    echo      Port 5173 [Frontend]  : Stopped / Free
)

curl -s -m 2 http://127.0.0.1:3001/api/health | findstr "Certificate Verification Backend" >nul 2>&1
if !errorlevel!==0 (
    echo [ERROR] Backend is still running on port 3001.
    set "STOP_FAILED=1"
) else (
    echo      Port 3001 [Backend]   : Stopped / Free
)

curl -s -m 2 -X POST -H "Content-Type: application/json" -d "{\"jsonrpc\":\"2.0\",\"method\":\"eth_chainId\",\"params\":[],\"id\":1}" http://127.0.0.1:8545 | findstr "0x7a69" >nul 2>&1
if !errorlevel!==0 (
    echo [ERROR] Hardhat node is still running on port 8545.
    set "STOP_FAILED=1"
) else (
    echo      Port 8545 [Blockchain]: Stopped / Free
)

echo.
if "!STOP_FAILED!"=="1" (
    echo ============================================================
    echo  [FAILED] One or more project services could not be stopped.
    echo ============================================================
    echo.
    if "%~1" neq "--no-pause" pause
    exit /b 1
) else (
    echo ============================================================
    echo  All CNS Project services successfully stopped and verified.
    echo  Unrelated processes were not affected.
    echo ============================================================
    echo.
)

endlocal
