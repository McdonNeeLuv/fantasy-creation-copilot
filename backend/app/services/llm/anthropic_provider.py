"""Anthropic (Claude) Provider。

Claude 原生 API 格式与 OpenAI 不完全一样（system 是顶层参数、
返回结构为 content blocks），所以单独适配一层。
"""

from anthropic import Anthropic

from .base import LLMProvider


class AnthropicProvider(LLMProvider):
    """用 anthropic 官方 SDK 调用 Claude 原生 API。"""

    def __init__(self, api_key: str, model: str):
        self.client = Anthropic(api_key=api_key)
        self.model = model

    def chat(self, system: str, prompt: str, max_tokens: int = 4000) -> str:
        response = self.client.messages.create(
            model=self.model,
            max_tokens=max_tokens,
            system=system,  # Claude 的 system 是顶层参数，不放进 messages
            messages=[{"role": "user", "content": prompt}],
        )
        # 拼接所有文本类型的 content block
        parts = [block.text for block in response.content if block.type == "text"]
        return "".join(parts).strip()
