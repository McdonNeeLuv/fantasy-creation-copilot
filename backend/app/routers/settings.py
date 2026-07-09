"""LLM 配置接口：让用户在前端「设置」里添加/修改 API，无需改 .env。

- GET  /api/settings/llm       查看当前生效配置（Key 打码）
- PUT  /api/settings/llm       保存配置到本地数据库（覆盖 .env）
- POST /api/settings/llm/test  用当前配置发一次极简请求，测试是否可用
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..schemas import LLMConfigIn
from ..services.consistency_checker import make_provider
from ..services.settings_service import masked_status, save_llm_config

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("/llm")
def get_llm_settings(db: Session = Depends(get_db)):
    return masked_status(db)


@router.put("/llm")
def update_llm_settings(payload: LLMConfigIn, db: Session = Depends(get_db)):
    save_llm_config(db, payload.model_dump(exclude_unset=True))
    return masked_status(db)


@router.post("/llm/test")
def test_llm_settings(db: Session = Depends(get_db)):
    """用当前生效配置发一个最小请求，验证连通性与 Key 是否有效。"""
    try:
        provider = make_provider(db)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    try:
        reply = provider.chat(
            "你是一个用于连通性测试的助手。",
            "请只回复两个字：正常",
            max_tokens=20,
        )
    except Exception as exc:  # noqa: BLE001 - 各家 SDK 异常类型不一，统一兜底
        raise HTTPException(
            status_code=502,
            detail=f"调用模型失败，请检查 base_url / API Key / 模型名：{exc}",
        ) from exc
    return {"ok": True, "reply": reply[:100]}
