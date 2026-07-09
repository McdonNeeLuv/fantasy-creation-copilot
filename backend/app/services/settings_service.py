"""LLM 配置解析：合并「数据库中用户保存的配置」与「.env 默认值」。

优先级：数据库中非空的字段 > .env / 环境变量。
这样既支持前端「设置」按钮动态配置，也保留了 .env 的部署方式。
"""

from sqlalchemy.orm import Session

from ..config import get_settings
from ..models import AppConfig

_CONFIG_ID = 1
_LLM_FIELDS = (
    "llm_provider",
    "llm_base_url",
    "llm_api_key",
    "llm_model",
    "anthropic_api_key",
    "anthropic_model",
)


def get_app_config(db: Session) -> AppConfig | None:
    return db.get(AppConfig, _CONFIG_ID)


def resolve_llm_config(db: Session) -> dict:
    """返回最终生效的 LLM 配置（DB 覆盖 env）。"""
    s = get_settings()
    config = {
        "llm_provider": s.llm_provider,
        "llm_base_url": s.llm_base_url,
        "llm_api_key": s.llm_api_key,
        "llm_model": s.llm_model,
        "anthropic_api_key": s.anthropic_api_key,
        "anthropic_model": s.anthropic_model,
    }
    row = get_app_config(db)
    if row is not None:
        for field in _LLM_FIELDS:
            value = getattr(row, field, None)
            if value:  # 仅当用户填了非空值才覆盖
                config[field] = value
    return config


def save_llm_config(db: Session, payload: dict) -> AppConfig:
    """保存/更新用户在前端填写的 LLM 配置。"""
    row = get_app_config(db)
    if row is None:
        row = AppConfig(id=_CONFIG_ID)
        db.add(row)
    for field in _LLM_FIELDS:
        if field in payload and payload[field] is not None:
            setattr(row, field, payload[field])
    db.commit()
    db.refresh(row)
    return row


def _mask(secret: str | None) -> str:
    if not secret:
        return ""
    if len(secret) <= 8:
        return "••••"
    return secret[:4] + "••••" + secret[-4:]


def masked_status(db: Session) -> dict:
    """给前端展示当前配置（Key 打码，不泄露明文），并标注来源。"""
    s = get_settings()
    row = get_app_config(db)
    config = resolve_llm_config(db)

    def source(field: str) -> str:
        if row is not None and getattr(row, field, None):
            return "database"
        if getattr(s, field, None):
            return "env"
        return "unset"

    return {
        "llm_provider": config["llm_provider"],
        "llm_base_url": config["llm_base_url"],
        "llm_model": config["llm_model"],
        "llm_api_key_masked": _mask(config["llm_api_key"]),
        "anthropic_model": config["anthropic_model"],
        "anthropic_api_key_masked": _mask(config["anthropic_api_key"]),
        "sources": {field: source(field) for field in _LLM_FIELDS},
        "configured": bool(
            (config["llm_provider"] == "openai_compatible" and config["llm_api_key"])
            or (config["llm_provider"] == "anthropic" and config["anthropic_api_key"])
        ),
    }
