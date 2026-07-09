"""FastAPI 应用入口。

启动：
    cd backend
    uvicorn app.main:app --reload --port 8000
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .database import init_db
from .routers import (
    analysis,
    chapters,
    characters,
    export,
    foreshadows,
    projects,
    relations,
    settings as settings_router,
    volumes,
    world_settings,
)

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # 启动时自动建表（SQLite 文件不存在会自动创建）
    init_db()
    yield


app = FastAPI(
    title="Novel Consistency Studio",
    description="长篇小说前后一致性检测与伏笔追踪辅助工具",
    version="0.1.0",
    lifespan=lifespan,
)

# 允许前端（Vite 开发服务器 localhost:5173）跨域访问
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    # 让前端能读取导出文件名（否则浏览器默认不暴露该响应头）
    expose_headers=["Content-Disposition"],
)

# 注册业务路由
app.include_router(projects.router)
app.include_router(volumes.router)
app.include_router(chapters.router)
app.include_router(characters.router)
app.include_router(relations.router)
app.include_router(world_settings.router)
app.include_router(foreshadows.router)
app.include_router(analysis.router)
app.include_router(export.router)
app.include_router(settings_router.router)


@app.get("/")
def root():
    return {
        "app": "Novel Consistency Studio",
        "status": "ok",
        "docs": "/docs",
    }


@app.get("/api/health")
def health():
    """健康检查，同时回显当前使用的 LLM 接入方式（不泄露 key）。"""
    return {
        "status": "healthy",
        "llm_provider": settings.llm_provider,
    }
