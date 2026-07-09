"""LLM 调用抽象层。

定义统一接口 LLMProvider，业务代码只依赖这个抽象，不关心底层是哪家模型商。
新增一家模型商 = 新增一个子类，无需改动业务代码。
"""

from abc import ABC, abstractmethod


class LLMProvider(ABC):
    """所有大模型 Provider 的统一抽象基类。

    子类只需实现 chat()，把「系统提示 + 用户提示」转成一段文本回复。
    """

    @abstractmethod
    def chat(self, system: str, prompt: str, max_tokens: int = 4000) -> str:
        """发起一次对话补全。

        Args:
            system: 系统提示词（角色 / 规则设定）。
            prompt: 用户提示词（具体任务内容）。
            max_tokens: 期望的最大输出 token 数。

        Returns:
            模型返回的纯文本回复。
        """
        raise NotImplementedError
