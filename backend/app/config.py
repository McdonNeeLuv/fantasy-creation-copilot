"""应用配置读取。

所有敏感信息（API Key、base_url 等）都从环境变量 / .env 文件读取，
绝不硬编码。项目根目录的 backend/.env 不会被提交到 git（见 .gitignore），
新用户请复制 backend/.env.example 为 backend/.env 后按注释填写。
"""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/ 目录（本文件位于 backend/app/config.py）
BACKEND_DIR = Path(__file__).resolve().parent.parent
ENV_FILE = BACKEND_DIR / ".env"


class Settings(BaseSettings):
    """从 .env / 环境变量加载的配置。

    字段名大小写不敏感，会自动匹配 .env 中的同名大写键。
    """

    # 选择使用哪种接入方式："openai_compatible" 或 "anthropic"
    llm_provider: str = "openai_compatible"

    # openai_compatible 方式所需（OpenAI / DeepSeek / Kimi / 通义千问 / OpenRouter / Ollama 等）
    llm_base_url: str = "https://api.deepseek.com/v1"
    llm_api_key: str = ""
    llm_model: str = "deepseek-chat"

    # anthropic 方式所需（Claude 原生 API）
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-sonnet-4-6"

    # 服务端口
    backend_port: int = 8000

    # 数据库文件（相对 backend/ 目录，跨平台）
    database_url: str = ""

    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )


@lru_cache
def get_settings() -> Settings:
    """返回单例配置，避免重复读取 .env。"""
    return Settings()
