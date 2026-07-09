"""导出已完成的小说：支持 .txt 和 .docx，可自选导出哪几章。

用法：
    GET /api/projects/{project_id}/export?format=txt
    GET /api/projects/{project_id}/export?format=docx&chapters=1,3,5

说明：旧版二进制 .doc（Word 97-2003）无法跨平台可靠生成，
      导出的 .docx 可直接用 Word/WPS 打开，再「另存为 .doc」即可。
"""

import io
import re
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Chapter, Project
from .deps import get_project_or_404

router = APIRouter(
    prefix="/api/projects/{project_id}",
    tags=["export"],
    dependencies=[Depends(get_project_or_404)],
)


def _select_chapters(db: Session, project_id: int, chapters: str | None) -> list[Chapter]:
    query = (
        db.query(Chapter)
        .filter(Chapter.project_id == project_id)
        .order_by(Chapter.order.asc())
    )
    all_chapters = query.all()
    if not chapters:
        return all_chapters
    # chapters 是逗号分隔的章节 id 列表；保持按 order 的顺序输出
    try:
        wanted = {int(x) for x in chapters.split(",") if x.strip()}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="chapters 需为逗号分隔的章节 id") from exc
    selected = [c for c in all_chapters if c.id in wanted]
    if not selected:
        raise HTTPException(status_code=400, detail="所选章节均不存在")
    return selected


def _safe_filename(name: str) -> str:
    cleaned = re.sub(r'[\\/:*?"<>|]', "_", name).strip() or "novel"
    return cleaned


def _content_disposition(filename: str) -> str:
    # 用 RFC 5987 编码文件名，兼容中文
    return f"attachment; filename*=UTF-8''{quote(filename)}"


def _build_txt(project: Project, chapters: list[Chapter]) -> bytes:
    parts = [project.title, ""]
    for c in chapters:
        parts.append(f"{c.title or '未命名'}")
        parts.append("")
        parts.append(c.content or "")
        parts.append("\n")
    return "\n".join(parts).encode("utf-8")


def _build_docx(project: Project, chapters: list[Chapter]) -> bytes:
    try:
        from docx import Document
    except ImportError as exc:  # pragma: no cover
        raise HTTPException(
            status_code=500,
            detail="缺少 python-docx 依赖，请 pip install -r requirements.txt",
        ) from exc
    doc = Document()
    doc.add_heading(project.title, level=0)
    for c in chapters:
        doc.add_heading(c.title or "未命名", level=1)
        for para in (c.content or "").split("\n"):
            doc.add_paragraph(para)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


@router.get("/export")
def export_project(
    project_id: int,
    format: str = Query("txt", pattern="^(txt|docx)$"),
    chapters: str | None = Query(
        None, description="逗号分隔的章节 id；留空则导出全部"
    ),
    db: Session = Depends(get_db),
):
    project = db.get(Project, project_id)
    selected = _select_chapters(db, project_id, chapters)
    base = _safe_filename(project.title)

    if format == "txt":
        data = _build_txt(project, selected)
        media = "text/plain; charset=utf-8"
        filename = f"{base}.txt"
    else:  # docx
        data = _build_docx(project, selected)
        media = (
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        )
        filename = f"{base}.docx"

    return StreamingResponse(
        io.BytesIO(data),
        media_type=media,
        headers={"Content-Disposition": _content_disposition(filename)},
    )
