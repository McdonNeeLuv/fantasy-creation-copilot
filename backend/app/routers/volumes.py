"""卷（Volume）CRUD。"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Chapter, Volume
from ..schemas import VolumeCreate, VolumeOut, VolumeUpdate
from .deps import get_project_or_404

router = APIRouter(
    prefix="/api/projects/{project_id}/volumes",
    tags=["volumes"],
    dependencies=[Depends(get_project_or_404)],
)


def _next_order(db: Session, project_id: int) -> int:
    current = (
        db.query(func.max(Volume.order)).filter(Volume.project_id == project_id).scalar()
    )
    return (current or 0) + 1


@router.get("", response_model=list[VolumeOut])
def list_volumes(project_id: int, db: Session = Depends(get_db)):
    return (
        db.query(Volume)
        .filter(Volume.project_id == project_id)
        .order_by(Volume.order.asc())
        .all()
    )


@router.post("", response_model=VolumeOut, status_code=201)
def create_volume(project_id: int, payload: VolumeCreate, db: Session = Depends(get_db)):
    order = payload.order if payload.order is not None else _next_order(db, project_id)
    vol = Volume(project_id=project_id, title=payload.title, order=order)
    db.add(vol)
    db.commit()
    db.refresh(vol)
    return vol


@router.put("/{volume_id}", response_model=VolumeOut)
def update_volume(
    project_id: int, volume_id: int, payload: VolumeUpdate, db: Session = Depends(get_db)
):
    vol = db.get(Volume, volume_id)
    if vol is None or vol.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"卷 {volume_id} 不存在")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(vol, field, value)
    db.commit()
    db.refresh(vol)
    return vol


@router.delete("/{volume_id}", status_code=204)
def delete_volume(project_id: int, volume_id: int, db: Session = Depends(get_db)):
    """删除卷。卷下章节不删除，volume_id 置空归入「未分卷」（DB 外键 SET NULL）。"""
    vol = db.get(Volume, volume_id)
    if vol is None or vol.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"卷 {volume_id} 不存在")
    # 显式置空，避免依赖数据库对 SQLite 外键的支持差异
    db.query(Chapter).filter(Chapter.volume_id == volume_id).update(
        {Chapter.volume_id: None}
    )
    db.delete(vol)
    db.commit()
