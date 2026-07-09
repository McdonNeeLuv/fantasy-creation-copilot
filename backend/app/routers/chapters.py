"""章节 CRUD + 批量上传 TXT。"""

from pathlib import PurePath

from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Chapter, Volume
from ..schemas import (
    ChapterCreate,
    ChapterOut,
    ChapterReorderItem,
    ChapterUpdate,
)
from ..services.chapter_split import is_volume_title, split_document
from ..services.file_extract import (
    SUPPORTED_EXTS,
    FileExtractError,
    UnsupportedFileType,
    extract_text,
)
from .deps import get_project_or_404

router = APIRouter(
    prefix="/api/projects/{project_id}/chapters",
    tags=["chapters"],
    dependencies=[Depends(get_project_or_404)],
)


def _count_words(text: str | None) -> int:
    """粗略统计字数：中文按字符计，去掉空白。"""
    if not text:
        return 0
    return len("".join(text.split()))


def _next_order(db: Session, project_id: int) -> int:
    current_max = (
        db.query(func.max(Chapter.order)).filter(Chapter.project_id == project_id).scalar()
    )
    return (current_max or 0) + 1


def _next_volume_order(db: Session, project_id: int) -> int:
    current = (
        db.query(func.max(Volume.order)).filter(Volume.project_id == project_id).scalar()
    )
    return (current or 0) + 1


@router.get("", response_model=list[ChapterOut])
def list_chapters(project_id: int, db: Session = Depends(get_db)):
    return (
        db.query(Chapter)
        .filter(Chapter.project_id == project_id)
        .order_by(Chapter.order.asc())
        .all()
    )


@router.post("", response_model=ChapterOut, status_code=201)
def create_chapter(
    project_id: int, payload: ChapterCreate, db: Session = Depends(get_db)
):
    order = payload.order if payload.order is not None else _next_order(db, project_id)
    chapter = Chapter(
        project_id=project_id,
        volume_id=payload.volume_id,
        title=payload.title,
        content=payload.content or "",
        order=order,
        word_count=_count_words(payload.content),
    )
    db.add(chapter)
    db.commit()
    db.refresh(chapter)
    return chapter


@router.post("/upload", response_model=list[ChapterOut], status_code=201)
async def upload_chapters(
    project_id: int,
    files: list[UploadFile],
    auto_split: bool = Query(
        True,
        description="是否自动识别文档内的章节标题并拆分为多章（默认开启）",
    ),
    db: Session = Depends(get_db),
):
    """批量上传文档导入为章节。

    - 支持格式：.txt / .md / .docx / .pdf（纯文本兼容 UTF-8 / GBK 编码）
    - auto_split=true（默认）：识别文档里的「第X章」等标题，自动拆成多章展示；
      识别不到标题则整篇作为一章，用文件名作标题
    - auto_split=false：每个文件导入为一章，文件名作标题
    - 单个文件格式不支持或解析失败时，返回 400 并指明是哪个文件
    """
    if not files:
        raise HTTPException(status_code=400, detail="未收到任何文件")

    # 按文件名排序，保证章节顺序稳定
    ordered = sorted(files, key=lambda f: (f.filename or ""))

    # 已存在的卷（按标题）+ 本次新建的卷，用于去重复用
    vol_by_title: dict[str, Volume] = {
        v.title: v for v in db.query(Volume).filter(Volume.project_id == project_id).all()
    }

    def get_or_create_volume(title: str) -> Volume:
        vol = vol_by_title.get(title)
        if vol is None:
            vol = Volume(
                project_id=project_id,
                title=title,
                order=_next_volume_order(db, project_id),
            )
            db.add(vol)
            db.flush()  # 拿到 id
            vol_by_title[title] = vol
        return vol

    created: list[Chapter] = []
    next_order = _next_order(db, project_id)
    for f in ordered:
        raw = await f.read()
        try:
            text = extract_text(f.filename or "", raw)
        except UnsupportedFileType as exc:
            raise HTTPException(status_code=400, detail=f"「{f.filename}」：{exc}") from exc
        except FileExtractError as exc:
            raise HTTPException(status_code=400, detail=f"「{f.filename}」解析失败：{exc}") from exc

        file_title = PurePath(f.filename or "未命名").stem or "未命名"

        if not auto_split:
            volumes = [{"title": None, "chapters": [{"title": "", "content": text}]}]
        else:
            volumes = split_document(text)
            # 若正文里没有卷标记，但文件名本身像卷标题，则用文件名作卷
            if (
                len(volumes) == 1
                and volumes[0]["title"] is None
                and is_volume_title(file_title)
            ):
                volumes[0]["title"] = file_title

        for vol_part in volumes:
            volume = (
                get_or_create_volume(vol_part["title"]) if vol_part["title"] else None
            )
            parts = vol_part["chapters"]
            for part in parts:
                # 拆分出的章节用识别到的标题；识别不到（单章/无标题）则用文件名
                title = part["title"] or (
                    file_title if len(parts) == 1 and not volume else "未命名"
                )
                content = part["content"]
                chapter = Chapter(
                    project_id=project_id,
                    volume_id=volume.id if volume else None,
                    title=title,
                    content=content,
                    order=next_order,
                    word_count=_count_words(content),
                )
                db.add(chapter)
                created.append(chapter)
                next_order += 1

    db.commit()
    for c in created:
        db.refresh(c)
    return created


@router.get("/upload/supported-formats")
def supported_upload_formats(project_id: int):
    """前端可据此展示/校验支持的上传格式。"""
    return {"formats": sorted(SUPPORTED_EXTS)}


@router.put("/reorder", response_model=list[ChapterOut])
def reorder_chapters(
    project_id: int,
    items: list[ChapterReorderItem],
    db: Session = Depends(get_db),
):
    """拖拽排序：批量更新章节 order，并可同时移动到其它卷（volume_id）。

    每个 item 里若带 volume_id 字段则一并更新（null 表示移到「未分卷」）。
    """
    by_id = {it.id: it for it in items}
    chapters = (
        db.query(Chapter)
        .filter(Chapter.project_id == project_id, Chapter.id.in_(by_id.keys()))
        .all()
    )
    # 校验传入的 volume_id 都属于本项目
    valid_vols = {
        v.id for v in db.query(Volume).filter(Volume.project_id == project_id).all()
    }
    for ch in chapters:
        item = by_id[ch.id]
        ch.order = item.order
        if item.volume_id is not None and item.volume_id not in valid_vols:
            raise HTTPException(
                status_code=400, detail=f"卷 {item.volume_id} 不存在或不属于本项目"
            )
        ch.volume_id = item.volume_id
    db.commit()
    return (
        db.query(Chapter)
        .filter(Chapter.project_id == project_id)
        .order_by(Chapter.order.asc())
        .all()
    )


@router.get("/{chapter_id}", response_model=ChapterOut)
def get_chapter(project_id: int, chapter_id: int, db: Session = Depends(get_db)):
    chapter = db.get(Chapter, chapter_id)
    if chapter is None or chapter.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"章节 {chapter_id} 不存在")
    return chapter


@router.put("/{chapter_id}", response_model=ChapterOut)
def update_chapter(
    project_id: int,
    chapter_id: int,
    payload: ChapterUpdate,
    db: Session = Depends(get_db),
):
    chapter = db.get(Chapter, chapter_id)
    if chapter is None or chapter.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"章节 {chapter_id} 不存在")
    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(chapter, field, value)
    if "content" in data:
        chapter.word_count = _count_words(chapter.content)
    db.commit()
    db.refresh(chapter)
    return chapter


@router.delete("/{chapter_id}", status_code=204)
def delete_chapter(project_id: int, chapter_id: int, db: Session = Depends(get_db)):
    chapter = db.get(Chapter, chapter_id)
    if chapter is None or chapter.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"章节 {chapter_id} 不存在")
    db.delete(chapter)
    db.commit()
