"""Pydantic schemas（请求 / 响应模型）。

命名约定：
    XxxCreate  —— 创建时的请求体（project_id 由 URL 路径提供，不放在 body 里）
    XxxUpdate  —— 局部更新请求体（所有字段可选）
    XxxOut     —— 返回给前端的响应模型（from_attributes 可直接由 ORM 对象转换）
"""

from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, ConfigDict

_ORM = ConfigDict(from_attributes=True)


# ---------------------------------------------------------------------------
# Project
# ---------------------------------------------------------------------------


class ProjectCreate(BaseModel):
    title: str
    genre: Optional[str] = None
    logline: Optional[str] = None
    # 可选：新建项目时顺便建第一章（小说名 + 第几章 + 章节名 + 正文）
    first_chapter_order: Optional[int] = None
    first_chapter_title: Optional[str] = None
    first_chapter_content: Optional[str] = None


class ProjectUpdate(BaseModel):
    title: Optional[str] = None
    genre: Optional[str] = None
    logline: Optional[str] = None


class ProjectOut(BaseModel):
    id: int
    title: str
    genre: Optional[str] = None
    logline: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = _ORM


# ---------------------------------------------------------------------------
# Chapter
# ---------------------------------------------------------------------------


class ChapterCreate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = ""
    order: Optional[int] = None  # 不传则自动追加到末尾
    volume_id: Optional[int] = None  # 归属的卷，空表示未分卷


class ChapterUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    order: Optional[int] = None
    volume_id: Optional[int] = None


class ChapterOut(BaseModel):
    id: int
    project_id: int
    volume_id: Optional[int] = None
    order: int
    title: Optional[str] = None
    content: Optional[str] = None
    word_count: int
    updated_at: datetime

    model_config = _ORM


class ChapterReorderItem(BaseModel):
    """拖拽排序：{id, order}，可选 volume_id（跨卷移动时传）。"""

    id: int
    order: int
    volume_id: Optional[int] = None


# ---------------------------------------------------------------------------
# Volume（卷）
# ---------------------------------------------------------------------------


class VolumeCreate(BaseModel):
    title: str
    order: Optional[int] = None


class VolumeUpdate(BaseModel):
    title: Optional[str] = None
    order: Optional[int] = None


class VolumeOut(BaseModel):
    id: int
    project_id: int
    order: int
    title: str

    model_config = _ORM


# ---------------------------------------------------------------------------
# Character
# ---------------------------------------------------------------------------


class CharacterCreate(BaseModel):
    name: str
    role: Optional[str] = None
    category: Optional[str] = None
    identity: Optional[str] = None
    personality: Optional[str] = None
    appearance: Optional[str] = None
    attributes: Optional[dict[str, Any]] = None
    first_appear_chapter: Optional[int] = None


class CharacterUpdate(BaseModel):
    name: Optional[str] = None
    role: Optional[str] = None
    category: Optional[str] = None
    identity: Optional[str] = None
    personality: Optional[str] = None
    appearance: Optional[str] = None
    attributes: Optional[dict[str, Any]] = None
    first_appear_chapter: Optional[int] = None
    position_x: Optional[float] = None
    position_y: Optional[float] = None


class CharacterPosition(BaseModel):
    position_x: float
    position_y: float


class CharacterOut(BaseModel):
    id: int
    project_id: int
    name: str
    role: Optional[str] = None
    category: Optional[str] = None
    identity: Optional[str] = None
    personality: Optional[str] = None
    appearance: Optional[str] = None
    attributes: Optional[dict[str, Any]] = None
    first_appear_chapter: Optional[int] = None
    position_x: Optional[float] = None
    position_y: Optional[float] = None

    model_config = _ORM


# ---------------------------------------------------------------------------
# WorldSetting
# ---------------------------------------------------------------------------


class WorldSettingCreate(BaseModel):
    category: Optional[str] = None
    title: str
    content: Optional[str] = None


class WorldSettingUpdate(BaseModel):
    category: Optional[str] = None
    title: Optional[str] = None
    content: Optional[str] = None


class WorldSettingOut(BaseModel):
    id: int
    project_id: int
    category: Optional[str] = None
    title: str
    content: Optional[str] = None

    model_config = _ORM


# ---------------------------------------------------------------------------
# Foreshadow
# ---------------------------------------------------------------------------


class ForeshadowCreate(BaseModel):
    description: str
    planted_chapter_id: Optional[int] = None
    resolved_chapter_id: Optional[int] = None
    status: str = "planted"  # planted/resolved/abandoned
    notes: Optional[str] = None


class ForeshadowUpdate(BaseModel):
    description: Optional[str] = None
    planted_chapter_id: Optional[int] = None
    resolved_chapter_id: Optional[int] = None
    status: Optional[str] = None
    notes: Optional[str] = None


class ForeshadowResolve(BaseModel):
    """标记伏笔已回收。"""

    resolved_chapter_id: int
    notes: Optional[str] = None


class ForeshadowOut(BaseModel):
    id: int
    project_id: int
    description: str
    planted_chapter_id: Optional[int] = None
    resolved_chapter_id: Optional[int] = None
    status: str
    notes: Optional[str] = None
    created_at: datetime

    model_config = _ORM


# ---------------------------------------------------------------------------
# ConsistencyIssue
# ---------------------------------------------------------------------------


class ConsistencyIssueCreate(BaseModel):
    chapter_id: Optional[int] = None
    issue_type: str = "other"  # character/number/skill/timeline/foreshadow/other
    description: str
    severity: str = "medium"  # low/medium/high
    status: str = "open"  # open/resolved/ignored


class ConsistencyIssueStatusUpdate(BaseModel):
    status: str  # open/resolved/ignored


class ConsistencyIssueOut(BaseModel):
    id: int
    project_id: int
    chapter_id: Optional[int] = None
    issue_type: str
    description: str
    severity: str
    status: str
    detected_at: datetime

    model_config = _ORM


# ---------------------------------------------------------------------------
# 分析结果（非持久化，供 suggest-foreshadows 直接返回）
# ---------------------------------------------------------------------------


class ForeshadowSuggestion(BaseModel):
    description: str
    reason: Optional[str] = None


class AnalyzeResult(BaseModel):
    """/analyze 的返回：新检测到并已入库的问题列表。"""

    chapter_id: int
    issues: list[ConsistencyIssueOut]


# ---------------------------------------------------------------------------
# CharacterRelation（人物关系）
# ---------------------------------------------------------------------------


class CharacterRelationCreate(BaseModel):
    # 图谱创建连线时用 id；手动列表创建时用名字。二者至少给一组。
    source_name: Optional[str] = None
    target_name: Optional[str] = None
    from_character_id: Optional[int] = None
    to_character_id: Optional[int] = None
    relation: Optional[str] = None
    relation_label: Optional[str] = None
    description: Optional[str] = None


class CharacterRelationUpdate(BaseModel):
    source_name: Optional[str] = None
    target_name: Optional[str] = None
    from_character_id: Optional[int] = None
    to_character_id: Optional[int] = None
    relation: Optional[str] = None
    relation_label: Optional[str] = None
    description: Optional[str] = None


class CharacterRelationOut(BaseModel):
    id: int
    project_id: int
    source_name: str
    target_name: str
    relation: Optional[str] = None
    description: Optional[str] = None
    from_character_id: Optional[int] = None
    to_character_id: Optional[int] = None
    relation_label: Optional[str] = None

    model_config = _ORM


# ---------------------------------------------------------------------------
# LLM 配置（前端「设置」按钮）
# ---------------------------------------------------------------------------


class LLMConfigIn(BaseModel):
    llm_provider: Optional[str] = None  # openai_compatible / anthropic
    llm_base_url: Optional[str] = None
    llm_api_key: Optional[str] = None
    llm_model: Optional[str] = None
    anthropic_api_key: Optional[str] = None
    anthropic_model: Optional[str] = None


# ---------------------------------------------------------------------------
# 设定提取（AI 自动识别人物/关系/世界观/伏笔）
# ---------------------------------------------------------------------------


class ExtractRequest(BaseModel):
    """按传入文本提取；也可用 chapter 级接口对某章提取。"""

    text: str


class ExtractResult(BaseModel):
    characters: list[CharacterOut]
    relationships: list[CharacterRelationOut]
    world_settings: list[WorldSettingOut]
    foreshadows: list[ForeshadowOut]
