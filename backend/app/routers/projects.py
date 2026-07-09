"""项目 CRUD。"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Chapter, Project
from ..schemas import ProjectCreate, ProjectOut, ProjectUpdate

router = APIRouter(prefix="/api/projects", tags=["projects"])


def _count_words(text: str | None) -> int:
    return len("".join((text or "").split()))


@router.get("", response_model=list[ProjectOut])
def list_projects(db: Session = Depends(get_db)):
    return db.query(Project).order_by(Project.updated_at.desc()).all()


@router.post("", response_model=ProjectOut, status_code=201)
def create_project(payload: ProjectCreate, db: Session = Depends(get_db)):
    data = payload.model_dump()
    # 拆出可选的「第一章」字段，其余用于建项目
    ch_order = data.pop("first_chapter_order", None)
    ch_title = data.pop("first_chapter_title", None)
    ch_content = data.pop("first_chapter_content", None)

    project = Project(**data)
    db.add(project)
    db.commit()
    db.refresh(project)

    # 若填写了任一第一章字段，则顺带创建第一章
    if ch_title or ch_content or ch_order is not None:
        chapter = Chapter(
            project_id=project.id,
            order=ch_order if ch_order is not None else 1,
            title=ch_title or "第一章",
            content=ch_content or "",
            word_count=_count_words(ch_content),
        )
        db.add(chapter)
        db.commit()
    return project


@router.get("/{project_id}", response_model=ProjectOut)
def get_project(project_id: int, db: Session = Depends(get_db)):
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail=f"项目 {project_id} 不存在")
    return project


@router.put("/{project_id}", response_model=ProjectOut)
def update_project(
    project_id: int, payload: ProjectUpdate, db: Session = Depends(get_db)
):
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail=f"项目 {project_id} 不存在")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(project, field, value)
    db.commit()
    db.refresh(project)
    return project


@router.delete("/{project_id}", status_code=204)
def delete_project(project_id: int, db: Session = Depends(get_db)):
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail=f"项目 {project_id} 不存在")
    db.delete(project)
    db.commit()
