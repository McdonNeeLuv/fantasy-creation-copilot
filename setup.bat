@echo off
REM ============================================================================
REM Fantasy Creation Copilot - first-run environment setup wizard (Windows)
REM
REM What it does:
REM   1. Check for Python 3.10+ and Node.js 18+
REM   2. Download any missing one from its OFFICIAL site and install silently
REM   3. Refresh PATH in this session (no need to reopen the window)
REM   4. Hand off to start.bat
REM
REM Run this ONCE. Afterwards just double-click start.bat.
REM
REM NOTE: keep this file ASCII-only. Non-ASCII bytes are parsed with the
REM console OEM code page and corrupt the script on non-UTF-8 systems.
REM ============================================================================
setlocal EnableExtensions

set "ROOT=%~dp0"
set "PS=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
set "WORK=%TEMP%\fcc-setup"

REM --- Pinned versions. Official sources only: python.org / nodejs.org ---
set "PY_VER=3.12.10"
set "PY_FILE=python-%PY_VER%-amd64.exe"
set "PY_URL=https://www.python.org/ftp/python/%PY_VER%/%PY_FILE%"

set "NODE_VER=v22.11.0"
set "NODE_FILE=node-%NODE_VER%-x64.msi"
set "NODE_URL=https://nodejs.org/dist/%NODE_VER%/%NODE_FILE%"

echo.
echo ======================================================
echo   Fantasy Creation Copilot - environment setup
echo ======================================================
echo.

REM --- Sanity: PowerShell must exist (used only to download) ---
if not exist "%PS%" (
    echo [ERROR] Windows PowerShell not found at:
    echo         %PS%
    echo         Cannot download installers. Install Python and Node.js manually:
    echo           https://www.python.org/downloads/
    echo           https://nodejs.org/
    goto :fail
)

REM --- Sanity: this script ships 64-bit x64 installers only ---
if /i not "%PROCESSOR_ARCHITECTURE%"=="AMD64" (
    echo [ERROR] Unsupported CPU architecture: %PROCESSOR_ARCHITECTURE%
    echo         This wizard only ships x64 installers.
    echo         Please install manually from the official sites:
    echo           https://www.python.org/downloads/
    echo           https://nodejs.org/
    goto :fail
)

REM --- Detect what is already present ---
call :check_python
call :check_node

if defined PY_OK (echo [OK]      Python %PYVER% found) else (echo [MISSING] Python 3.10+ not found)
if defined NODE_OK (echo [OK]      Node.js v%NODEVER% found) else (echo [MISSING] Node.js 18+ not found)
echo.

if defined PY_OK if defined NODE_OK (
    echo Environment already complete - nothing to install.
    goto :handoff
)

REM --- Installing requires admin. Only demand it when we actually must install. ---
fltmc >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Administrator rights are required to install Python / Node.js.
    echo.
    echo         Close this window, then RIGHT-CLICK setup.bat and choose
    echo         "Run as administrator".
    goto :fail
)

if not exist "%WORK%" mkdir "%WORK%"

if not defined PY_OK (
    echo ==^> Installing Python %PY_VER%
    call :download "%PY_URL%" "%WORK%\%PY_FILE%" || goto :netfail
    echo     Running installer ^(silent, this can take a minute^)
    REM start /wait: the installer is a GUI-subsystem exe, cmd would not wait for it
    start /wait "" "%WORK%\%PY_FILE%" /quiet InstallAllUsers=1 PrependPath=1 Include_test=0
    if errorlevel 1 (
        echo [ERROR] Python installer exited with an error.
        echo         Try running %WORK%\%PY_FILE% by hand to see the message.
        goto :fail
    )
    echo     Python installed.
    echo.
)

if not defined NODE_OK (
    echo ==^> Installing Node.js %NODE_VER%
    call :download "%NODE_URL%" "%WORK%\%NODE_FILE%" || goto :netfail
    echo     Running installer ^(silent, this can take a minute^)
    start /wait "" msiexec /i "%WORK%\%NODE_FILE%" /quiet /norestart
    if errorlevel 1 (
        echo [ERROR] Node.js installer exited with an error.
        echo         Try running %WORK%\%NODE_FILE% by hand to see the message.
        goto :fail
    )
    echo     Node.js installed.
    echo.
)

REM --- Pull the freshly written PATH out of the registry into this session ---
echo ==^> Refreshing PATH for this session
call :refresh_path

REM --- Verify the refresh actually worked ---
call :check_python
call :check_node

if not defined PY_OK goto :reopen
if not defined NODE_OK goto :reopen

echo     PATH refreshed successfully.
echo.

:handoff
echo ==^> Handing off to start.bat
echo.
call "%ROOT%start.bat"
exit /b %errorlevel%


REM ============================================================================
REM Subroutines
REM ============================================================================

REM Sets PY_OK=1 and PYVER if python >= 3.10 is on PATH.
REM An unconfigured Microsoft Store alias prints nothing, so PYVER stays empty
REM and we correctly treat it as "not installed".
:check_python
set "PY_OK="
set "PYVER="
for /f "tokens=2" %%v in ('python --version 2^>nul') do set "PYVER=%%v"
if not defined PYVER goto :eof
for /f "tokens=1,2 delims=." %%a in ("%PYVER%") do (
    set "PYMAJ=%%a"
    set "PYMIN=%%b"
)
REM Reject non-numeric output rather than letting GEQ do a string compare
echo %PYMAJ%| findstr /r "^[0-9][0-9]*$" >nul || goto :eof
echo %PYMIN%| findstr /r "^[0-9][0-9]*$" >nul || goto :eof
REM Parenthesised on purpose: "if COND set X & goto :eof" would run the goto
REM unconditionally, because cmd splits on & before evaluating the if.
if %PYMAJ% GTR 3 (
    set "PY_OK=1"
) else if %PYMAJ% EQU 3 (
    if %PYMIN% GEQ 10 set "PY_OK=1"
)
goto :eof

REM Sets NODE_OK=1 and NODEVER if node >= 18 is on PATH.
:check_node
set "NODE_OK="
set "NODEVER="
for /f "tokens=*" %%v in ('node --version 2^>nul') do set "NODEVER=%%v"
if not defined NODEVER goto :eof
set "NODEVER=%NODEVER:v=%"
for /f "tokens=1 delims=." %%a in ("%NODEVER%") do set "NODEMAJ=%%a"
echo %NODEMAJ%| findstr /r "^[0-9][0-9]*$" >nul || goto :eof
if %NODEMAJ% GEQ 18 set "NODE_OK=1"
goto :eof

REM :download <url> <dest>  -> exit code 1 on any failure
:download
echo     Downloading %~nx2
"%PS%" -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; try { Invoke-WebRequest -Uri '%~1' -OutFile '%~2' -UseBasicParsing } catch { Write-Host ('    ' + $_.Exception.Message); exit 1 }"
if errorlevel 1 exit /b 1
if not exist "%~2" exit /b 1
exit /b 0

REM Re-read system + user PATH from the registry so newly installed tools
REM become visible without reopening the console.
:refresh_path
set "SYSPATH="
set "USRPATH="
for /f "tokens=2,*" %%a in ('reg query "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Environment" /v Path 2^>nul ^| findstr /r /c:"REG_EXPAND_SZ" /c:"REG_SZ"') do set "SYSPATH=%%b"
for /f "tokens=2,*" %%a in ('reg query "HKCU\Environment" /v Path 2^>nul ^| findstr /r /c:"REG_EXPAND_SZ" /c:"REG_SZ"') do set "USRPATH=%%b"
REM "call set" forces a second expansion pass so %SystemRoot%-style entries resolve
if defined USRPATH (
    call set "PATH=%SYSPATH%;%USRPATH%"
) else (
    call set "PATH=%SYSPATH%"
)
goto :eof


REM ============================================================================
REM Failure exits
REM ============================================================================

:netfail
echo.
echo [ERROR] Download failed.
echo.
echo         The installers are fetched straight from the official sites:
echo           %PY_URL%
echo           %NODE_URL%
echo.
echo         If your network cannot reach python.org / nodejs.org, either
echo         configure a proxy for this machine, or install manually:
echo           1. Python 3.10+  https://www.python.org/downloads/
echo              IMPORTANT: tick "Add python.exe to PATH" in the installer.
echo           2. Node.js LTS   https://nodejs.org/
echo         Then double-click start.bat - setup.bat is not needed.
goto :fail

:reopen
echo.
echo [WARN]  Installed successfully, but the new PATH is not visible yet
echo         in this window.
echo.
echo         Close this window and double-click start.bat to continue.
echo.
pause
exit /b 0

:fail
echo.
pause
exit /b 1
