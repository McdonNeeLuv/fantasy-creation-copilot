#!/usr/bin/env bash
# 繁思创作助手 · 一键启动脚本（macOS / Linux）
# 作用：准备后端虚拟环境+依赖 → 后台启动后端 → 准备前端依赖 → 启动前端
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

# 选择 python 命令
if command -v python3 >/dev/null 2>&1; then PY=python3; else PY=python; fi

echo "==> 准备后端（backend）"
cd "$ROOT/backend"

if [ ! -d ".venv" ]; then
  echo "    创建虚拟环境 .venv"
  "$PY" -m venv .venv
fi
# shellcheck disable=SC1091
source .venv/bin/activate

echo "    安装后端依赖"
pip install -q --upgrade pip
pip install -q -r requirements.txt

if [ ! -f ".env" ]; then
  echo "    未找到 .env，从 .env.example 复制一份（请稍后填入你的 API Key）"
  cp .env.example .env
fi

echo "==> 后台启动后端（http://localhost:8000）"
uvicorn app.main:app --port 8000 &
BACKEND_PID=$!

# 退出脚本时顺带关掉后端
cleanup() {
  echo ""
  echo "==> 停止后端（PID $BACKEND_PID）"
  kill "$BACKEND_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "==> 准备前端（frontend）"
cd "$ROOT/frontend"
if [ ! -d "node_modules" ]; then
  echo "    安装前端依赖（npm install）"
  npm install
fi

echo ""
echo "======================================================"
echo "  服务已启动，请访问 http://localhost:5173"
echo "  后端 API 文档： http://localhost:8000/docs"
echo "  按 Ctrl+C 可同时停止前端与后端"
echo "======================================================"
echo ""

# 前台运行前端（Ctrl+C 触发上面的 cleanup 关闭后端）
npm run dev
