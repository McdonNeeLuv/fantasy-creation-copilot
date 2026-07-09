"""伏笔 CRUD + 标记回收。"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Chapter, Foreshadow
from ..schemas import (
    ForeshadowCreate,
    ForeshadowOut,
    ForeshadowResolve,
    ForeshadowUpdate,
)
from ..services.consistency_checker import (
    ConsistencyCheckError,
    suggest_foreshadow_revision,
)
from .deps import get_project_or_404

router = APIRouter(
    prefix="/api/projects/{project_id}/foreshadows",
    tags=["foreshadows"],
    dependencies=[Depends(get_project_or_404)],
)


@router.get("", response_model=list[ForeshadowOut])
def list_foreshadows(project_id: int, db: Session = Depends(get_db)):
    return (
        db.query(Foreshadow)
        .filter(Foreshadow.project_id == project_id)
        .order_by(Foreshadow.created_at.asc())
        .all()
    )


@router.post("", response_model=ForeshadowOut, status_code=201)
def create_foreshadow(
    project_id: int, payload: ForeshadowCreate, db: Session = Depends(get_db)
):
    foreshadow = Foreshadow(project_id=project_id, **payload.model_dump())
    db.add(foreshadow)
    db.commit()
    db.refresh(foreshadow)
    return foreshadow


@router.get("/{foreshadow_id}", response_model=ForeshadowOut)
def get_foreshadow(project_id: int, foreshadow_id: int, db: Session = Depends(get_db)):
    fs = db.get(Foreshadow, foreshadow_id)
    if fs is None or fs.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"伏笔 {foreshadow_id} 不存在")
    return fs


@router.put("/{foreshadow_id}", response_model=ForeshadowOut)
def update_foreshadow(
    project_id: int,
    foreshadow_id: int,
    payload: ForeshadowUpdate,
    db: Session = Depends(get_db),
):
    fs = db.get(Foreshadow, foreshadow_id)
    if fs is None or fs.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"伏笔 {foreshadow_id} 不存在")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(fs, field, value)
    db.commit()
    db.refresh(fs)
    return fs


@router.put("/{foreshadow_id}/resolve", response_model=ForeshadowOut)
def resolve_foreshadow(
    project_id: int,
    foreshadow_id: int,
    payload: ForeshadowResolve,
    db: Session = Depends(get_db),
):
    """标记伏笔已回收，并记录回收章节。"""
    fs = db.get(Foreshadow, foreshadow_id)
    if fs is None or fs.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"伏笔 {foreshadow_id} 不存在")

    # 校验回收章节属于本项目
    chapter = db.get(Chapter, payload.resolved_chapter_id)
    if chapter is None or chapter.project_id != project_id:
        raise HTTPException(
            status_code=400,
            detail=f"回收章节 {payload.resolved_chapter_id} 不存在或不属于本项目",
        )

    fs.resolved_chapter_id = payload.resolved_chapter_id
    fs.status = "resolved"
    if payload.notes is not None:
        fs.notes = payload.notes
    db.commit()
    db.refresh(fs)
    return fs


@router.post("/{foreshadow_id}/suggest")
def suggest_foreshadow(
    project_id: int, foreshadow_id: int, db: Session = Depends(get_db)
):
    """AI 修改建议：结合埋设章节与最新剧情，给出如何回收/补救该伏笔的纯文本建议。"""
    fs = db.get(Foreshadow, foreshadow_id)
    if fs is None or fs.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"伏笔 {foreshadow_id} 不存在")
    try:
        suggestion = suggest_foreshadow_revision(db, project_id, fs)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ConsistencyCheckError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return {"suggestion": suggestion}


@router.delete("/{foreshadow_id}", status_code=204)
def delete_foreshadow(project_id: int, foreshadow_id: int, db: Session = Depends(get_db)):
    fs = db.get(Foreshadow, foreshadow_id)
    if fs is None or fs.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"伏笔 {foreshadow_id} 不存在")
    db.delete(fs)
    db.commit()
