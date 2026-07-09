"""一致性检测业务逻辑层。

职责：
  1. 从数据库拉取项目的人物 / 世界观 / 待回收伏笔，格式化成文本上下文；
  2. 通过 get_llm_provider() 拿到可插拔的 LLM Provider（不锁定任何一家模型商），
     以「专业网文编辑」视角比对本章正文与已有设定，找出矛盾；
  3. 对模型输出做防御性 JSON 解析，解析失败时返回明确提示而非崩溃；
  4. 把检测到的问题写入 ConsistencyIssue 表。

AI 调用一律走 LLMProvider 抽象层，本文件不出现任何厂商 SDK 的直接调用。
"""

import json
import re
from typing import Any

from sqlalchemy.orm import Session

from sqlalchemy.orm import Session

from ..models import Chapter, Character, ConsistencyIssue, Foreshadow, WorldSetting
from .llm.base import LLMProvider
from .llm.factory import build_provider
from .settings_service import resolve_llm_config

_VALID_ISSUE_TYPES = {"character", "number", "skill", "timeline", "foreshadow", "other"}
_VALID_SEVERITY = {"low", "medium", "high"}


def make_provider(db: Session) -> LLMProvider:
    """按「数据库配置覆盖 .env」的优先级构建 LLM Provider。"""
    return build_provider(resolve_llm_config(db))


# ---------------------------------------------------------------------------
# 上下文构建
# ---------------------------------------------------------------------------


def _format_characters(characters: list[Character]) -> str:
    if not characters:
        return "（暂无人物设定）"
    lines = []
    for c in characters:
        attrs = ""
        if c.attributes:
            attrs = "；数值/技能：" + ", ".join(
                f"{k}={v}" for k, v in c.attributes.items()
            )
        lines.append(
            f"- {c.name}（{c.role or '未标注定位'}）："
            f"身份={c.identity or '—'}；性格={c.personality or '—'}；"
            f"外貌={c.appearance or '—'}{attrs}"
        )
    return "\n".join(lines)


def _format_world_settings(settings: list[WorldSetting]) -> str:
    if not settings:
        return "（暂无世界观设定）"
    return "\n".join(
        f"- [{s.category or '通用'}] {s.title}：{s.content or '—'}" for s in settings
    )


def _format_foreshadows(foreshadows: list[Foreshadow]) -> str:
    if not foreshadows:
        return "（暂无待回收伏笔）"
    return "\n".join(f"- {f.description}" for f in foreshadows)


# 每次调用给模型的正文字符预算（保守，给设定上下文/提示词/输出留足空间）
PROJECT_CHAR_BUDGET = 16000


def build_chapter_texts(db: Session, project_id: int) -> list[tuple[str, str]]:
    """按阅读顺序返回 [(章节标签, 正文), ...]。"""
    chapters = (
        db.query(Chapter)
        .filter(Chapter.project_id == project_id)
        .order_by(Chapter.order.asc())
        .all()
    )
    result = []
    for ch in chapters:
        if not (ch.content or "").strip():
            continue
        label = f"第{ch.order}章 {ch.title or '未命名'}"
        result.append((label, ch.content))
    return result


def batch_chapter_texts(
    chapter_texts: list[tuple[str, str]], budget: int = PROJECT_CHAR_BUDGET
) -> list[list[tuple[str, str]]]:
    """把章节按字符预算分成若干批，尽量整章不拆断。"""
    batches: list[list[tuple[str, str]]] = []
    current: list[tuple[str, str]] = []
    size = 0
    for label, content in chapter_texts:
        clen = len(content) + len(label)
        if current and size + clen > budget:
            batches.append(current)
            current = []
            size = 0
        current.append((label, content))
        size += clen
    if current:
        batches.append(current)
    return batches


def build_context(db: Session, project_id: int) -> str:
    """拉取项目设定并格式化成给 AI 的参考上下文。"""
    characters = (
        db.query(Character).filter(Character.project_id == project_id).all()
    )
    settings = (
        db.query(WorldSetting).filter(WorldSetting.project_id == project_id).all()
    )
    pending_foreshadows = (
        db.query(Foreshadow)
        .filter(
            Foreshadow.project_id == project_id,
            Foreshadow.status == "planted",
        )
        .all()
    )

    return (
        "【已确立的人物设定】\n"
        f"{_format_characters(characters)}\n\n"
        "【已确立的世界观设定】\n"
        f"{_format_world_settings(settings)}\n\n"
        "【尚未回收的伏笔】\n"
        f"{_format_foreshadows(pending_foreshadows)}"
    )


# ---------------------------------------------------------------------------
# 防御性 JSON 解析
# ---------------------------------------------------------------------------


def _extract_json_array(text: str) -> list[Any]:
    """从模型输出里尽量稳地抠出一个 JSON 数组。

    容忍以下情况：
      - 正常纯 JSON
      - 被 ```json ... ``` 代码块包裹
      - 前后有多余说明文字
    解析失败抛 ValueError（调用方转成明确提示）。
    """
    if not text or not text.strip():
        raise ValueError("模型返回为空")

    cleaned = text.strip()

    # 去掉 markdown 代码块围栏
    fence = re.match(r"^```(?:json)?\s*(.*?)\s*```$", cleaned, re.DOTALL)
    if fence:
        cleaned = fence.group(1).strip()

    # 先直接尝试
    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError:
        # 退而求其次：截取第一个 [ 到最后一个 ] 之间的内容
        start = cleaned.find("[")
        end = cleaned.rfind("]")
        if start == -1 or end == -1 or end <= start:
            raise ValueError("模型输出中未找到有效的 JSON 数组")
        try:
            parsed = json.loads(cleaned[start : end + 1])
        except json.JSONDecodeError as exc:
            raise ValueError(f"模型输出不是合法 JSON：{exc}") from exc

    if isinstance(parsed, dict):
        # 有的模型会包成 {"issues": [...]}
        for key in ("issues", "results", "data", "suggestions"):
            if isinstance(parsed.get(key), list):
                return parsed[key]
        raise ValueError("模型返回了对象而非数组，且不含已知的列表字段")

    if not isinstance(parsed, list):
        raise ValueError("模型输出不是 JSON 数组")
    return parsed


def _normalize_issue(item: dict) -> dict:
    """把单条问题规整为合法字段，非法枚举值兜底。"""
    issue_type = str(item.get("issue_type", "other")).strip().lower()
    if issue_type not in _VALID_ISSUE_TYPES:
        issue_type = "other"
    severity = str(item.get("severity", "medium")).strip().lower()
    if severity not in _VALID_SEVERITY:
        severity = "medium"
    return {
        "issue_type": issue_type,
        "description": str(item.get("description", "")).strip(),
        "severity": severity,
    }


# ---------------------------------------------------------------------------
# 核心检测
# ---------------------------------------------------------------------------

_SYSTEM_PROMPT = (
    "你是一位经验丰富的专业网文编辑，擅长审校长篇小说的前后一致性。"
    "你会严谨地比对新章节正文与已确立的设定，找出人物属性、数值、技能、"
    "时间线等方面的矛盾。你只输出 JSON，不做多余解释。"
)


def _build_check_prompt(context: str, chapter: Chapter) -> str:
    return (
        f"{context}\n\n"
        f"【本章正文】第 {chapter.order} 章《{chapter.title or '未命名'}》：\n"
        f"{chapter.content or '（空）'}\n\n"
        "请以专业网文编辑视角，逐条比对本章正文与上方已有设定，"
        "找出所有前后不一致之处（人物属性/数值/技能/时间线矛盾等）。\n"
        "输出要求：只输出一个 JSON 数组，不要用 markdown 代码块包裹，不要任何额外文字。"
        "数组每个元素形如："
        '{"issue_type":"character|number|skill|timeline|foreshadow|other",'
        '"description":"具体矛盾说明","severity":"low|medium|high"}。'
        "若未发现任何矛盾，返回空数组 []。"
    )


class ConsistencyCheckError(Exception):
    """检测流程中可预期的错误（如模型输出无法解析），供路由转成 4xx/502。"""


def safe_chat(
    provider: LLMProvider, system: str, prompt: str, max_tokens: int = 4000
) -> str:
    """调用 provider.chat 并把各家 SDK 的网络/鉴权异常统一转成 ConsistencyCheckError。

    这样错误的 base_url / API Key / 模型名会得到清晰的 502，而不是 500 崩溃。
    （Key 完全未配置的情况在构建 provider 时就已抛 ValueError -> 400。）
    """
    try:
        return provider.chat(system, prompt, max_tokens)
    except Exception as exc:  # noqa: BLE001 - 各家 SDK 异常类型不一，统一兜底
        raise ConsistencyCheckError(
            f"调用模型失败，请检查 base_url / API Key / 模型名是否正确：{exc}"
        ) from exc


def check_chapter(
    db: Session,
    project_id: int,
    chapter: Chapter,
    provider: LLMProvider | None = None,
) -> list[ConsistencyIssue]:
    """检测单个章节的一致性，并把结果写入 ConsistencyIssue 表。

    Raises:
        ValueError: LLM 未配置（由 factory 抛出，路由转 400）。
        ConsistencyCheckError: 模型输出无法解析（路由转 502）。
    """
    provider = provider or make_provider(db)
    context = build_context(db, project_id)
    prompt = _build_check_prompt(context, chapter)

    raw = safe_chat(provider, _SYSTEM_PROMPT, prompt)

    try:
        items = _extract_json_array(raw)
    except ValueError as exc:
        raise ConsistencyCheckError(
            f"AI 返回结果无法解析为一致性问题列表：{exc}。原始返回（截断）："
            f"{raw[:300]}"
        ) from exc

    created: list[ConsistencyIssue] = []
    for item in items:
        if not isinstance(item, dict):
            continue
        norm = _normalize_issue(item)
        if not norm["description"]:
            continue
        issue = ConsistencyIssue(
            project_id=project_id,
            chapter_id=chapter.id,
            issue_type=norm["issue_type"],
            description=norm["description"],
            severity=norm["severity"],
            status="open",
        )
        db.add(issue)
        created.append(issue)

    db.commit()
    for issue in created:
        db.refresh(issue)
    return created


def _build_project_check_prompt(context: str, full_text: str, part_hint: str) -> str:
    return (
        f"{context}\n\n"
        f"【小说正文{part_hint}】\n{full_text}\n\n"
        "请以专业网文编辑视角，通读上面的正文，结合已有设定，"
        "找出【全文范围内】所有前后不一致之处（人物属性/数值/技能/时间线矛盾，"
        "以及跨章节的自相矛盾）。\n"
        "输出要求：只输出一个 JSON 数组，不要用 markdown 代码块包裹，不要任何额外文字。"
        "数组每个元素形如："
        '{"issue_type":"character|number|skill|timeline|foreshadow|other",'
        '"description":"具体矛盾说明（注明涉及的章节）","severity":"low|medium|high"}。'
        "若未发现任何矛盾，返回空数组 []。"
    )


def check_project(
    db: Session,
    project_id: int,
    provider: LLMProvider | None = None,
) -> list[ConsistencyIssue]:
    """对【整个项目的全部章节】做一致性检测（长文自动分批）。

    先清掉本项目旧的「未处理(open)」自动检测结果，避免重复堆积，再写入新结果。
    """
    provider = provider or make_provider(db)
    context = build_context(db, project_id)
    chapter_texts = build_chapter_texts(db, project_id)
    if not chapter_texts:
        return []

    batches = batch_chapter_texts(chapter_texts)

    collected: list[dict] = []
    for i, batch in enumerate(batches):
        full_text = "\n\n".join(f"{label}\n{content}" for label, content in batch)
        hint = f"（第 {i + 1}/{len(batches)} 部分）" if len(batches) > 1 else ""
        raw = safe_chat(provider, _SYSTEM_PROMPT, _build_project_check_prompt(context, full_text, hint))
        try:
            items = _extract_json_array(raw)
        except ValueError as exc:
            raise ConsistencyCheckError(
                f"AI 返回结果无法解析为一致性问题列表：{exc}。原始返回（截断）：{raw[:300]}"
            ) from exc
        collected.extend(it for it in items if isinstance(it, dict))

    # 清理旧的 open 检测结果，避免多次检测重复堆积
    db.query(ConsistencyIssue).filter(
        ConsistencyIssue.project_id == project_id,
        ConsistencyIssue.status == "open",
    ).delete()

    created: list[ConsistencyIssue] = []
    for item in collected:
        norm = _normalize_issue(item)
        if not norm["description"]:
            continue
        issue = ConsistencyIssue(
            project_id=project_id,
            chapter_id=None,  # 全文级检测，不绑定单一章节
            issue_type=norm["issue_type"],
            description=norm["description"],
            severity=norm["severity"],
            status="open",
        )
        db.add(issue)
        created.append(issue)

    db.commit()
    for issue in created:
        db.refresh(issue)
    return created


# ---------------------------------------------------------------------------
# 伏笔建议（只返回建议，不写库）
# ---------------------------------------------------------------------------

_FORESHADOW_SYSTEM_PROMPT = (
    "你是一位专业网文编辑，擅长识别小说中可能埋设的伏笔。"
    "你只输出 JSON，不做多余解释。"
)


def suggest_foreshadows(
    db: Session,
    project_id: int,
    chapter: Chapter,
    provider: LLMProvider | None = None,
) -> list[dict]:
    """分析本章可能存在的新伏笔，只返回建议，不自动写入数据库。

    Raises:
        ValueError: LLM 未配置。
        ConsistencyCheckError: 模型输出无法解析。
    """
    provider = provider or make_provider(db)
    context = build_context(db, project_id)
    prompt = (
        f"{context}\n\n"
        f"【本章正文】第 {chapter.order} 章《{chapter.title or '未命名'}》：\n"
        f"{chapter.content or '（空）'}\n\n"
        "请找出本章中可能埋设的新伏笔（暗示、悬念、未解释的细节等）。\n"
        "输出要求：只输出一个 JSON 数组，不要用 markdown 代码块包裹，不要额外文字。"
        '每个元素形如：{"description":"伏笔内容","reason":"为什么它像伏笔"}。'
        "若没有发现伏笔，返回空数组 []。"
    )

    raw = safe_chat(provider, _FORESHADOW_SYSTEM_PROMPT, prompt)

    try:
        items = _extract_json_array(raw)
    except ValueError as exc:
        raise ConsistencyCheckError(
            f"AI 返回结果无法解析为伏笔建议列表：{exc}。原始返回（截断）：{raw[:300]}"
        ) from exc

    suggestions: list[dict] = []
    for item in items:
        if not isinstance(item, dict):
            continue
        desc = str(item.get("description", "")).strip()
        if not desc:
            continue
        suggestions.append(
            {"description": desc, "reason": str(item.get("reason", "")).strip() or None}
        )
    return suggestions


# ---------------------------------------------------------------------------
# 伏笔「AI 修改建议」（返回纯文本建议）
# ---------------------------------------------------------------------------

_FS_SUGGEST_SYSTEM_PROMPT = (
    "你是一位资深网文编辑，擅长伏笔的埋设与回收。你会针对作者标记的某条伏笔，"
    "结合正文，给出务实、可操作的建议。用简洁的中文分点回答，不要用 JSON。"
)


def suggest_foreshadow_revision(
    db: Session,
    project_id: int,
    foreshadow,
    provider: LLMProvider | None = None,
) -> str:
    """针对一条伏笔给出 AI 修改/回收建议（纯文本）。

    上下文包含：伏笔描述、埋设章节正文、以及项目最新几章正文。
    """
    provider = provider or make_provider(db)

    planted_text = ""
    if foreshadow.planted_chapter_id:
        planted = db.get(Chapter, foreshadow.planted_chapter_id)
        if planted and planted.content:
            planted_text = f"第{planted.order}章《{planted.title or '未命名'}》：\n{planted.content}"

    # 最新 3 章正文，帮助判断当前剧情进度
    latest = (
        db.query(Chapter)
        .filter(Chapter.project_id == project_id)
        .order_by(Chapter.order.desc())
        .limit(3)
        .all()
    )
    latest = list(reversed(latest))
    latest_text = "\n\n".join(
        f"第{c.order}章《{c.title or '未命名'}》：\n{(c.content or '')[:1500]}"
        for c in latest
        if (c.content or "").strip()
    )

    status_cn = {"planted": "已埋设未回收", "resolved": "已回收", "abandoned": "已放弃"}.get(
        foreshadow.status, foreshadow.status
    )

    prompt = (
        f"【伏笔】{foreshadow.description}\n"
        f"【当前状态】{status_cn}\n\n"
        f"【埋设章节正文】\n{planted_text or '（未指定埋设章节）'}\n\n"
        f"【最近章节正文】\n{latest_text or '（暂无正文）'}\n\n"
        "请针对这条伏笔给出具体建议，包含但不限于：\n"
        "1. 建议在第几章附近回收比较自然；\n"
        "2. 可以怎样在剧情中自然地带出、呼应或回收它（给出具体思路）；\n"
        "3. 如果这条伏笔已经拖得过久，是否建议放弃或如何补救圆回来。\n"
        "回答简洁分点即可。"
    )

    return safe_chat(provider, _FS_SUGGEST_SYSTEM_PROMPT, prompt, max_tokens=1200)
