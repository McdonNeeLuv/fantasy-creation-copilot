@echo off
REM 繁思创作助手 · 一键启动脚本（Windows）
REM 作用：准备后端虚拟环境+依赖 -> 新窗口启动后端 -> 准备前端依赖 -> 启动前端
setlocal
chcp 65001 >nul
cd /d "%~dp0"

echo ==^> 准备后端（backend）
cd backend

if not exist ".venv\" (
    echo     创建虚拟环境 .venv
    python -m venv .venv
    if errorlevel 1 (
        echo [错误] 创建虚拟环境失败，请确认已安装 Python 3.10+ 并加入 PATH。
        pause
        exit /b 1
    )
)

call .venv\Scripts\activate.bat

echo     安装后端依赖
python -m pip install --upgrade pip -q
pip install -r requirements.txt -q

if not exist ".env" (
    echo     未找到 .env，从 .env.example 复制一份（请稍后填入你的 API Key）
    copy /Y .env.example .env >nul
)

echo ==^> 新窗口启动后端（http://localhost:8000）
start "繁思-后端" cmd /k "call .venv\Scripts\activate.bat && uvicorn app.main:app --port 8000"

cd ..\frontend

echo ==^> 准备前端（frontend）
if not exist "node_modules\" (
    echo     安装前端依赖（npm install）
    call npm install
)

echo.
echo ======================================================
echo   服务已启动，请访问 http://localhost:5173
echo   后端 API 文档： http://localhost:8000/docs
echo   关闭本窗口或按 Ctrl+C 可停止前端；后端在另一个窗口，关掉即可
echo ======================================================
echo.

call npm run dev

endlocal
