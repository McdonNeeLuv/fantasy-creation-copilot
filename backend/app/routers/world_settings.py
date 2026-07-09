"""世界观设定 CRUD。"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import WorldSetting
from ..schemas import WorldSettingCreate, WorldSettingOut, WorldSettingUpdate
from .deps import get_project_or_404

router = APIRouter(
    prefix="/api/projects/{project_id}/world-settings",
    tags=["world_settings"],
    dependencies=[Depends(get_project_or_404)],
)


@router.get("", response_model=list[WorldSettingOut])
def list_world_settings(project_id: int, db: Session = Depends(get_db)):
    return (
        db.query(WorldSetting)
        .filter(WorldSetting.project_id == project_id)
        .order_by(WorldSetting.id.asc())
        .all()
    )


@router.post("", response_model=WorldSettingOut, status_code=201)
def create_world_setting(
    project_id: int, payload: WorldSettingCreate, db: Session = Depends(get_db)
):
    setting = WorldSetting(project_id=project_id, **payload.model_dump())
    db.add(setting)
    db.commit()
    db.refresh(setting)
    return setting


@router.get("/{setting_id}", response_model=WorldSettingOut)
def get_world_setting(project_id: int, setting_id: int, db: Session = Depends(get_db)):
    setting = db.get(WorldSetting, setting_id)
    if setting is None or setting.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"世界观条目 {setting_id} 不存在")
    return setting


@router.put("/{setting_id}", response_model=WorldSettingOut)
def update_world_setting(
    project_id: int,
    setting_id: int,
    payload: WorldSettingUpdate,
    db: Session = Depends(get_db),
):
    setting = db.get(WorldSetting, setting_id)
    if setting is None or setting.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"世界观条目 {setting_id} 不存在")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(setting, field, value)
    db.commit()
    db.refresh(setting)
    return setting


@router.delete("/{setting_id}", status_code=204)
def delete_world_setting(project_id: int, setting_id: int, db: Session = Depends(get_db)):
    setting = db.get(WorldSetting, setting_id)
    if setting is None or setting.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"世界观条目 {setting_id} 不存在")
    db.delete(setting)
    db.commit()
