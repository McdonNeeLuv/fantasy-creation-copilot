"""人物关系 CRUD。"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Character, CharacterRelation
from ..schemas import (
    CharacterRelationCreate,
    CharacterRelationOut,
    CharacterRelationUpdate,
)
from .deps import get_project_or_404


def _reconcile(db: Session, project_id: int, data: dict) -> dict:
    """让「按 id」与「按名字」两种表示保持一致，两种视图共用同一批数据。

    - 给了 from/to_character_id：补齐 source/target_name（人物名）
    - 只给了名字：尝试按名字反查 id
    - label 与 relation 互补
    """
    def name_of(cid):
        c = db.get(Character, cid) if cid else None
        return c.name if c and c.project_id == project_id else None

    def id_of(name):
        if not name:
            return None
        c = (
            db.query(Character)
            .filter(Character.project_id == project_id, Character.name == name)
            .first()
        )
        return c.id if c else None

    if data.get("from_character_id"):
        data["source_name"] = data.get("source_name") or name_of(data["from_character_id"])
    elif data.get("source_name"):
        data["from_character_id"] = data.get("from_character_id") or id_of(data["source_name"])

    if data.get("to_character_id"):
        data["target_name"] = data.get("target_name") or name_of(data["to_character_id"])
    elif data.get("target_name"):
        data["to_character_id"] = data.get("to_character_id") or id_of(data["target_name"])

    label = data.get("relation_label") or data.get("relation")
    if label:
        data["relation_label"] = label
        data["relation"] = data.get("relation") or label
    return data

router = APIRouter(
    prefix="/api/projects/{project_id}/relations",
    tags=["relations"],
    dependencies=[Depends(get_project_or_404)],
)


@router.get("", response_model=list[CharacterRelationOut])
def list_relations(project_id: int, db: Session = Depends(get_db)):
    return (
        db.query(CharacterRelation)
        .filter(CharacterRelation.project_id == project_id)
        .order_by(CharacterRelation.id.asc())
        .all()
    )


@router.post("", response_model=CharacterRelationOut, status_code=201)
def create_relation(
    project_id: int, payload: CharacterRelationCreate, db: Session = Depends(get_db)
):
    data = _reconcile(db, project_id, payload.model_dump())
    if not data.get("source_name") or not data.get("target_name"):
        raise HTTPException(status_code=400, detail="关系需要两端人物（名字或 id）")
    rel = CharacterRelation(project_id=project_id, **data)
    db.add(rel)
    db.commit()
    db.refresh(rel)
    return rel


@router.put("/{relation_id}", response_model=CharacterRelationOut)
def update_relation(
    project_id: int,
    relation_id: int,
    payload: CharacterRelationUpdate,
    db: Session = Depends(get_db),
):
    rel = db.get(CharacterRelation, relation_id)
    if rel is None or rel.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"关系 {relation_id} 不存在")
    data = payload.model_dump(exclude_unset=True)
    # 更新标签时保持 relation 与 relation_label 一致
    if "relation_label" in data and "relation" not in data:
        data["relation"] = data["relation_label"]
    for field, value in data.items():
        setattr(rel, field, value)
    db.commit()
    db.refresh(rel)
    return rel


@router.delete("/{relation_id}", status_code=204)
def delete_relation(project_id: int, relation_id: int, db: Session = Depends(get_db)):
    rel = db.get(CharacterRelation, relation_id)
    if rel is None or rel.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"关系 {relation_id} 不存在")
    db.delete(rel)
    db.commit()
