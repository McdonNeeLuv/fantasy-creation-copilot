"""从正文自动提取「故事设定」：人物、人物关系、世界观、伏笔。

走同一个可插拔 LLMProvider 抽象层。对模型输出做防御性 JSON 解析，
写库时按名称/标题/描述去重，避免重复导入。返回本次新建的条目供前端展示。
"""

import json
import re

from sqlalchemy.orm import Session

from ..models import (
    Character,
    CharacterRelation,
    Foreshadow,
    WorldSetting,
)
from .consistency_checker import (
    ConsistencyCheckError,
    batch_chapter_texts,
    build_chapter_texts,
    make_provider,
    safe_chat,
)
from .llm.base import LLMProvider

_SYSTEM_PROMPT = (
    "你是一位专业网文编辑与设定整理师。你会通读小说正文，"
    "提炼出其中出现的人物、人物之间的关系、世界观设定与可能的伏笔。"
    "你只输出 JSON，不做多余解释。"
)


def _build_prompt(text: str) -> str:
    return (
        "请阅读下面的小说正文，提取其中的设定信息。\n\n"
        f"【正文】\n{text}\n\n"
        "输出要求：只输出一个 JSON 对象（不要用 markdown 代码块包裹，不要额外文字），"
        "结构如下：\n"
        "{\n"
        '  "characters": [{"name":"姓名","role":"定位(主角/配角/反派等)",'
        '"identity":"身份背景","personality":"性格","appearance":"外貌",'
        '"attributes":{"年龄":"","等级":"","技能":""}}],\n'
        '  "relationships": [{"source":"人物A","target":"人物B","relation":"关系(如师徒/父子/仇敌)","description":"补充说明"}],\n'
        '  "world_settings": [{"category":"分类(势力/地理/体系等)","title":"名称","content":"说明"}],\n'
        '  "foreshadows": [{"description":"可能的伏笔内容"}]\n'
        "}\n"
        "只提取正文中确有依据的信息；某一类没有就返回空数组。attributes 里没有的字段可省略。"
    )


def _loads_json_object(text: str) -> dict:
    """从模型输出里稳健地解析出一个 JSON 对象。"""
    if not text or not text.strip():
        raise ValueError("模型返回为空")
    cleaned = text.strip()
    fence = re.match(r"^```(?:json)?\s*(.*?)\s*```$", cleaned, re.DOTALL)
    if fence:
        cleaned = fence.group(1).strip()
    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start == -1 or end == -1 or end <= start:
            raise ValueError("模型输出中未找到有效的 JSON 对象")
        parsed = json.loads(cleaned[start : end + 1])
    if not isinstance(parsed, dict):
        raise ValueError("模型输出不是 JSON 对象")
    return parsed


def _as_list(value) -> list:
    return value if isinstance(value, list) else []


def _norm(s) -> str:
    return str(s or "").strip()


def extract_entities(
    db: Session,
    project_id: int,
    text: str,
    provider: LLMProvider | None = None,
    max_tokens: int = 4000,
) -> dict:
    """提取并写入设定，返回本次新建的条目（去重后）。

    Raises:
        ValueError: LLM 未配置（路由转 400）。
        ConsistencyCheckError: 模型输出无法解析（路由转 502）。
    """
    if not _norm(text):
        return {"characters": [], "relationships": [], "world_settings": [], "foreshadows": []}

    provider = provider or make_provider(db)
    raw = safe_chat(provider, _SYSTEM_PROMPT, _build_prompt(text), max_tokens)

    try:
        data = _loads_json_object(raw)
    except ValueError as exc:
        raise ConsistencyCheckError(
            f"AI 返回结果无法解析为设定信息：{exc}。原始返回（截断）：{raw[:300]}"
        ) from exc

    result = {"characters": [], "relationships": [], "world_settings": [], "foreshadows": []}

    # ---- 人物（按姓名去重）----
    existing_names = {
        c.name.strip().lower()
        for c in db.query(Character).filter(Character.project_id == project_id).all()
    }
    for item in _as_list(data.get("characters")):
        if not isinstance(item, dict):
            continue
        name = _norm(item.get("name"))
        if not name or name.lower() in existing_names:
            continue
        attrs = item.get("attributes")
        char = Character(
            project_id=project_id,
            name=name,
            role=_norm(item.get("role")) or None,
            identity=_norm(item.get("identity")) or None,
            personality=_norm(item.get("personality")) or None,
            appearance=_norm(item.get("appearance")) or None,
            attributes=attrs if isinstance(attrs, dict) else None,
        )
        db.add(char)
        existing_names.add(name.lower())
        result["characters"].append(char)

    # ---- 人物关系（按 source+target+relation 去重）----
    # 先 flush 让本批新建的人物拿到 id，便于把关系连到人物节点（供图谱使用）
    db.flush()
    name_to_id = {
        c.name.strip().lower(): c.id
        for c in db.query(Character).filter(Character.project_id == project_id).all()
    }
    existing_rel = {
        (r.source_name.strip().lower(), r.target_name.strip().lower(), (r.relation or "").strip().lower())
        for r in db.query(CharacterRelation)
        .filter(CharacterRelation.project_id == project_id)
        .all()
    }
    for item in _as_list(data.get("relationships")):
        if not isinstance(item, dict):
            continue
        src = _norm(item.get("source"))
        tgt = _norm(item.get("target"))
        rel = _norm(item.get("relation"))
        if not src or not tgt:
            continue
        key = (src.lower(), tgt.lower(), rel.lower())
        if key in existing_rel:
            continue
        relation = CharacterRelation(
            project_id=project_id,
            source_name=src,
            target_name=tgt,
            relation=rel or None,
            relation_label=rel or None,
            from_character_id=name_to_id.get(src.lower()),
            to_character_id=name_to_id.get(tgt.lower()),
            description=_norm(item.get("description")) or None,
        )
        db.add(relation)
        existing_rel.add(key)
        result["relationships"].append(relation)

    # ---- 世界观（按标题去重）----
    existing_titles = {
        s.title.strip().lower()
        for s in db.query(WorldSetting).filter(WorldSetting.project_id == project_id).all()
    }
    for item in _as_list(data.get("world_settings")):
        if not isinstance(item, dict):
            continue
        title = _norm(item.get("title"))
        if not title or title.lower() in existing_titles:
            continue
        ws = WorldSetting(
            project_id=project_id,
            category=_norm(item.get("category")) or None,
            title=title,
            content=_norm(item.get("content")) or None,
        )
        db.add(ws)
        existing_titles.add(title.lower())
        result["world_settings"].append(ws)

    # ---- 伏笔（按描述去重）----
    existing_desc = {
        f.description.strip().lower()
        for f in db.query(Foreshadow).filter(Foreshadow.project_id == project_id).all()
    }
    for item in _as_list(data.get("foreshadows")):
        if isinstance(item, dict):
            desc = _norm(item.get("description"))
        else:
            desc = _norm(item)
        if not desc or desc.lower() in existing_desc:
            continue
        fs = Foreshadow(project_id=project_id, description=desc, status="planted")
        db.add(fs)
        existing_desc.add(desc.lower())
        result["foreshadows"].append(fs)

    db.commit()
    for group in result.values():
        for obj in group:
            db.refresh(obj)
    return result


def extract_project(
    db: Session,
    project_id: int,
    provider: LLMProvider | None = None,
) -> dict:
    """对【整个项目全部章节】做设定提取（长文自动分批），合并各批新建的条目。

    去重由 extract_entities 逐批对照数据库完成，跨批重复也不会重复写入。
    """
    provider = provider or make_provider(db)
    chapter_texts = build_chapter_texts(db, project_id)
    total = {"characters": [], "relationships": [], "world_settings": [], "foreshadows": []}
    if not chapter_texts:
        return total

    for batch in batch_chapter_texts(chapter_texts):
        text = "\n\n".join(f"{label}\n{content}" for label, content in batch)
        res = extract_entities(db, project_id, text, provider)
        for key in total:
            total[key].extend(res[key])
    return total
