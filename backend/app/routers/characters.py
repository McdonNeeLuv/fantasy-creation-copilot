"""人物库 CRUD。"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Character, CharacterRelation
from ..schemas import (
    CharacterCreate,
    CharacterOut,
    CharacterPosition,
    CharacterUpdate,
)
from .deps import get_project_or_404

router = APIRouter(
    prefix="/api/projects/{project_id}/characters",
    tags=["characters"],
    dependencies=[Depends(get_project_or_404)],
)


@router.get("", response_model=list[CharacterOut])
def list_characters(project_id: int, db: Session = Depends(get_db)):
    return (
        db.query(Character)
        .filter(Character.project_id == project_id)
        .order_by(Character.id.asc())
        .all()
    )


@router.post("", response_model=CharacterOut, status_code=201)
def create_character(
    project_id: int, payload: CharacterCreate, db: Session = Depends(get_db)
):
    character = Character(project_id=project_id, **payload.model_dump())
    db.add(character)
    db.commit()
    db.refresh(character)
    return character


@router.get("/{character_id}", response_model=CharacterOut)
def get_character(project_id: int, character_id: int, db: Session = Depends(get_db)):
    character = db.get(Character, character_id)
    if character is None or character.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"人物 {character_id} 不存在")
    return character


@router.put("/{character_id}", response_model=CharacterOut)
def update_character(
    project_id: int,
    character_id: int,
    payload: CharacterUpdate,
    db: Session = Depends(get_db),
):
    character = db.get(Character, character_id)
    if character is None or character.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"人物 {character_id} 不存在")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(character, field, value)
    db.commit()
    db.refresh(character)
    return character


@router.put("/{character_id}/position", response_model=CharacterOut)
def save_character_position(
    project_id: int,
    character_id: int,
    payload: CharacterPosition,
    db: Session = Depends(get_db),
):
    """保存人物节点在关系图谱画布上的位置。"""
    character = db.get(Character, character_id)
    if character is None or character.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"人物 {character_id} 不存在")
    character.position_x = payload.position_x
    character.position_y = payload.position_y
    db.commit()
    db.refresh(character)
    return character


@router.delete("/{character_id}", status_code=204)
def delete_character(project_id: int, character_id: int, db: Session = Depends(get_db)):
    character = db.get(Character, character_id)
    if character is None or character.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"人物 {character_id} 不存在")
    # 连带删除图谱里引用该人物的连线（不依赖 SQLite 外键级联）
    db.query(CharacterRelation).filter(
        CharacterRelation.project_id == project_id,
        (CharacterRelation.from_character_id == character_id)
        | (CharacterRelation.to_character_id == character_id),
    ).delete(synchronize_session=False)
    db.delete(character)
    db.commit()
