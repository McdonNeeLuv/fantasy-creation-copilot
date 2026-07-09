"""数据模型（SQLAlchemy declarative）。

小说创作辅助工具的核心实体：
项目 / 章节 / 人物 / 世界观 / 伏笔 / 一致性问题。
"""

from datetime import datetime, timezone

from sqlalchemy import (
    JSON,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from .database import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Project(Base):
    """小说项目。"""

    __tablename__ = "projects"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    genre = Column(String(100), nullable=True)
    logline = Column(Text, nullable=True)  # 一句话故事梗概
    created_at = Column(DateTime, default=_now, nullable=False)
    updated_at = Column(DateTime, default=_now, onupdate=_now, nullable=False)

    volumes = relationship(
        "Volume", back_populates="project", cascade="all, delete-orphan"
    )
    chapters = relationship(
        "Chapter", back_populates="project", cascade="all, delete-orphan"
    )
    characters = relationship(
        "Character", back_populates="project", cascade="all, delete-orphan"
    )
    relations = relationship(
        "CharacterRelation", back_populates="project", cascade="all, delete-orphan"
    )
    world_settings = relationship(
        "WorldSetting", back_populates="project", cascade="all, delete-orphan"
    )
    foreshadows = relationship(
        "Foreshadow", back_populates="project", cascade="all, delete-orphan"
    )
    issues = relationship(
        "ConsistencyIssue", back_populates="project", cascade="all, delete-orphan"
    )


class Volume(Base):
    """卷：一个项目下可包含多个卷，卷下面再包含多个章节。"""

    __tablename__ = "volumes"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(
        Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    order = Column(Integer, nullable=False, default=0)
    title = Column(String(255), nullable=False)

    project = relationship("Project", back_populates="volumes")


class Chapter(Base):
    """章节。可归属于某个卷（volume_id 为空表示「未分卷」）。"""

    __tablename__ = "chapters"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(
        Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # 允许为空以兼容不分卷的情况；卷被删时置空（章节归入未分卷）
    volume_id = Column(
        Integer, ForeignKey("volumes.id", ondelete="SET NULL"), nullable=True, index=True
    )
    order = Column(Integer, nullable=False, default=0)  # 章节排序
    title = Column(String(255), nullable=True)
    content = Column(Text, nullable=True, default="")
    word_count = Column(Integer, nullable=False, default=0)
    updated_at = Column(DateTime, default=_now, onupdate=_now, nullable=False)

    project = relationship("Project", back_populates="chapters")


class Character(Base):
    """人物设定。"""

    __tablename__ = "characters"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(
        Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name = Column(String(255), nullable=False)
    role = Column(String(100), nullable=True)  # 主角/配角/反派等
    category = Column(String(100), nullable=True)  # 用户自定义分类（阵营/门派等）
    identity = Column(Text, nullable=True)  # 身份背景
    personality = Column(Text, nullable=True)  # 性格
    appearance = Column(Text, nullable=True)  # 外貌
    # 灵活数值：年龄、等级、技能列表、境界等，用 JSON 存储以适配任意小说设定
    attributes = Column(JSON, nullable=True, default=dict)
    first_appear_chapter = Column(Integer, nullable=True)  # 首次登场章节
    # 关系图谱里节点在画布上的位置（可空，未布局时前端自动排布）
    position_x = Column(Float, nullable=True)
    position_y = Column(Float, nullable=True)

    project = relationship("Project", back_populates="characters")


class CharacterRelation(Base):
    """人物关系（可由 AI 提取或手动添加）。

    用名字字符串存储关系两端，兼容 AI 提取时人物可能尚未入库的情况。
    """

    __tablename__ = "character_relations"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(
        Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    source_name = Column(String(255), nullable=False)  # 关系起点人物名
    target_name = Column(String(255), nullable=False)  # 关系终点人物名
    relation = Column(String(255), nullable=True)  # 关系类型，如 师徒/父子/仇敌
    description = Column(Text, nullable=True)
    # 关系图谱用：连线两端人物 id 与连线标签（与上面的名字字段并存，便于两种视图共用）
    from_character_id = Column(
        Integer, ForeignKey("characters.id", ondelete="CASCADE"), nullable=True, index=True
    )
    to_character_id = Column(
        Integer, ForeignKey("characters.id", ondelete="CASCADE"), nullable=True, index=True
    )
    relation_label = Column(String(255), nullable=True)

    project = relationship("Project", back_populates="relations")


class WorldSetting(Base):
    """世界观设定条目。"""

    __tablename__ = "world_settings"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(
        Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    category = Column(String(100), nullable=True)  # 地理/势力/魔法体系/历史等
    title = Column(String(255), nullable=False)
    content = Column(Text, nullable=True)

    project = relationship("Project", back_populates="world_settings")


class Foreshadow(Base):
    """伏笔（埋设与回收追踪）。"""

    __tablename__ = "foreshadows"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(
        Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    description = Column(Text, nullable=False)  # 伏笔内容
    planted_chapter_id = Column(
        Integer, ForeignKey("chapters.id", ondelete="SET NULL"), nullable=True
    )  # 埋设章节
    resolved_chapter_id = Column(
        Integer, ForeignKey("chapters.id", ondelete="SET NULL"), nullable=True
    )  # 回收章节
    status = Column(String(20), nullable=False, default="planted")  # planted/resolved/abandoned
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=_now, nullable=False)

    project = relationship("Project", back_populates="foreshadows")


class ConsistencyIssue(Base):
    """一致性问题（检测结果）。"""

    __tablename__ = "consistency_issues"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(
        Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    chapter_id = Column(
        Integer, ForeignKey("chapters.id", ondelete="SET NULL"), nullable=True
    )
    # character/number/skill/timeline/foreshadow/other
    issue_type = Column(String(20), nullable=False, default="other")
    description = Column(Text, nullable=False)
    severity = Column(String(20), nullable=False, default="medium")  # low/medium/high
    status = Column(String(20), nullable=False, default="open")  # open/resolved/ignored
    detected_at = Column(DateTime, default=_now, nullable=False)

    project = relationship("Project", back_populates="issues")


class AppConfig(Base):
    """全局应用配置（单行，id 固定为 1）。

    用于让用户在前端「设置」里配置 LLM 接入方式，无需手动改 .env。
    留空的字段会回退到 .env / 环境变量。API Key 存于本地数据库
    （已被 .gitignore 忽略），不会提交到仓库。
    """

    __tablename__ = "app_config"

    id = Column(Integer, primary_key=True)  # 固定为 1
    llm_provider = Column(String(50), nullable=True)
    llm_base_url = Column(String(500), nullable=True)
    llm_api_key = Column(String(500), nullable=True)
    llm_model = Column(String(200), nullable=True)
    anthropic_api_key = Column(String(500), nullable=True)
    anthropic_model = Column(String(200), nullable=True)
    updated_at = Column(DateTime, default=_now, onupdate=_now, nullable=False)
