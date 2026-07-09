"""LLM Provider 工厂。

build_provider(config) 根据一个配置字典决定实例化哪个 Provider，
配置来源可以是 .env，也可以是用户在前端「设置」里保存到数据库的值
（见 services/settings_service.py）。业务代码只依赖抽象 LLMProvider。
"""

from ...config import get_settings
from .anthropic_provider import AnthropicProvider
from .base import LLMProvider
from .openai_compatible import OpenAICompatibleProvider


def build_provider(config: dict) -> LLMProvider:
    """根据配置字典创建对应的 Provider 实例。

    config 需要包含键：llm_provider / llm_base_url / llm_api_key / llm_model /
    anthropic_api_key / anthropic_model。

    Raises:
        ValueError: 配置缺失或 provider 值非法（路由层会转成 400）。
    """
    provider = (config.get("llm_provider") or "").strip().lower()

    if provider == "openai_compatible":
        if not config.get("llm_api_key"):
            raise ValueError(
                "尚未配置 API Key。请点击左下角「设置」填写，或在 backend/.env 中配置 LLM_API_KEY。"
            )
        return OpenAICompatibleProvider(
            base_url=config.get("llm_base_url") or "",
            api_key=config.get("llm_api_key") or "",
            model=config.get("llm_model") or "",
        )

    if provider == "anthropic":
        if not config.get("anthropic_api_key"):
            raise ValueError(
                "尚未配置 Anthropic API Key。请点击左下角「设置」填写，或在 backend/.env 中配置 ANTHROPIC_API_KEY。"
            )
        return AnthropicProvider(
            api_key=config.get("anthropic_api_key") or "",
            model=config.get("anthropic_model") or "",
        )

    raise ValueError(
        f"未知的 LLM_PROVIDER: {provider!r}。仅支持 \"openai_compatible\" 或 \"anthropic\"。"
    )


def get_llm_provider() -> LLMProvider:
    """仅用 .env 配置构建 Provider（不含数据库覆盖）。"""
    s = get_settings()
    return build_provider(
        {
            "llm_provider": s.llm_provider,
            "llm_base_url": s.llm_base_url,
            "llm_api_key": s.llm_api_key,
            "llm_model": s.llm_model,
            "anthropic_api_key": s.anthropic_api_key,
            "anthropic_model": s.anthropic_model,
        }
    )
