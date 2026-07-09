"""OpenAI 兼容 Provider。

绝大多数模型商都兼容 OpenAI 的 /chat/completions 接口，
只要 base_url 和 api_key 可配置，就能通用兼容：
  - OpenAI      https://api.openai.com/v1
  - DeepSeek    https://api.deepseek.com/v1
  - Kimi        https://api.moonshot.cn/v1
  - 通义千问     https://dashscope.aliyuncs.com/compatible-mode/v1
  - OpenRouter  https://openrouter.ai/api/v1
  - 本地 Ollama  http://localhost:11434/v1
"""

from openai import OpenAI

from .base import LLMProvider


class OpenAICompatibleProvider(LLMProvider):
    """用 openai 官方 SDK 调用任意兼容 OpenAI 格式的模型商。"""

    def __init__(self, base_url: str, api_key: str, model: str):
        # 本地 Ollama 等可能不需要真实 key，但 SDK 要求非空，给个占位符
        self.client = OpenAI(base_url=base_url, api_key=api_key or "not-needed")
        self.model = model

    def chat(self, system: str, prompt: str, max_tokens: int = 4000) -> str:
        response = self.client.chat.completions.create(
            model=self.model,
            max_tokens=max_tokens,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": prompt},
            ],
        )
        return (response.choices[0].message.content or "").strip()
