@echo off
REM Fantasy Creation Copilot - one-click start script (Windows)
REM Steps: backend venv + deps -> start backend in a new window -> frontend deps -> start frontend
REM NOTE: keep this file ASCII-only. Non-ASCII bytes are parsed with the console OEM
REM code page and corrupt the script on non-UTF-8 systems.
setlocal

set "ROOT=%~dp0"
set "BACKEND=%ROOT%backend"
set "FRONTEND=%ROOT%frontend"

echo ==^> Preparing backend
cd /d "%BACKEND%" || (
    echo [ERROR] backend folder not found: %BACKEND%
    pause
    exit /b 1
)

if not exist ".venv\Scripts\activate.bat" (
    echo     Creating virtualenv .venv
    python -m venv .venv
    if errorlevel 1 (
        echo [ERROR] Failed to create virtualenv. Install Python 3.10+ and add it to PATH.
        pause
        exit /b 1
    )
)

call ".venv\Scripts\activate.bat"

echo     Installing backend dependencies
python -m pip install --upgrade pip -q
python -m pip install -r "%BACKEND%\requirements.txt" -q
if errorlevel 1 (
    echo [ERROR] pip install failed.
    pause
    exit /b 1
)

if not exist ".env" (
    echo     No .env found, copying from .env.example ^(fill in your API key later^)
    copy /Y ".env.example" ".env" >nul
)

echo ==^> Starting backend in a new window ^(http://localhost:8000^)
start "Backend" /d "%BACKEND%" cmd /k "call .venv\Scripts\activate.bat && uvicorn app.main:app --port 8000"

echo ==^> Preparing frontend
cd /d "%FRONTEND%" || (
    echo [ERROR] frontend folder not found: %FRONTEND%
    pause
    exit /b 1
)

if not exist "node_modules\" (
    echo     Installing frontend dependencies ^(npm install^)
    call npm install
    if errorlevel 1 (
        echo [ERROR] npm install failed.
        pause
        exit /b 1
    )
)

echo.
echo ======================================================
echo   Frontend: http://localhost:5173
echo   Backend API docs: http://localhost:8000/docs
echo   Ctrl+C or close this window stops the frontend.
echo   The backend runs in the other window - close it to stop.
echo ======================================================
echo.

call npm run dev

endlocal
