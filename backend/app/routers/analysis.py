"""一致性检测 / 伏笔建议 / 问题管理 相关路由。

AI 相关调用都经由 services/consistency_checker，后者走 LLMProvider 抽象层。
路由层负责把不同异常翻译成合适的 HTTP 状态码：
  - LLM 未配置（ValueError）        -> 400，提示去 .env 配置
  - 模型输出无法解析 / 调用异常     -> 502
"""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Chapter, ConsistencyIssue
from ..schemas import (
    ConsistencyIssueOut,
    ConsistencyIssueStatusUpdate,
    ExtractRequest,
    ExtractResult,
    ForeshadowSuggestion,
)
from ..services.consistency_checker import (
    ConsistencyCheckError,
    check_chapter,
    check_project,
    suggest_foreshadows,
)
from ..services.extractor import extract_entities, extract_project
from .deps import get_project_or_404

router = APIRouter(
    prefix="/api/projects/{project_id}",
    tags=["analysis"],
    dependencies=[Depends(get_project_or_404)],
)

_VALID_STATUS = {"open", "resolved", "ignored"}


def _get_chapter_or_404(db: Session, project_id: int, chapter_id: int) -> Chapter:
    chapter = db.get(Chapter, chapter_id)
    if chapter is None or chapter.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"章节 {chapter_id} 不存在")
    return chapter


@router.post("/chapters/{chapter_id}/analyze", response_model=list[ConsistencyIssueOut])
def analyze_chapter(
    project_id: int, chapter_id: int, db: Session = Depends(get_db)
):
    """对指定章节做一致性检测，新问题写入库并返回。"""
    chapter = _get_chapter_or_404(db, project_id, chapter_id)
    try:
        issues = check_chapter(db, project_id, chapter)
    except ValueError as exc:
        # LLM 未配置：给出清晰的 400，而不是 500 崩溃
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ConsistencyCheckError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return issues


@router.post(
    "/chapters/{chapter_id}/suggest-foreshadows",
    response_model=list[ForeshadowSuggestion],
)
def suggest_chapter_foreshadows(
    project_id: int, chapter_id: int, db: Session = Depends(get_db)
):
    """分析本章可能的新伏笔，只返回建议、不写库。"""
    chapter = _get_chapter_or_404(db, project_id, chapter_id)
    try:
        suggestions = suggest_foreshadows(db, project_id, chapter)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ConsistencyCheckError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return suggestions


@router.post("/analyze", response_model=list[ConsistencyIssueOut])
def analyze_project(project_id: int, db: Session = Depends(get_db)):
    """对整个项目的全部章节做一致性检测（长文自动分批）。"""
    try:
        issues = check_project(db, project_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ConsistencyCheckError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return issues


@router.post("/extract-all", response_model=ExtractResult)
def extract_whole_project(project_id: int, db: Session = Depends(get_db)):
    """从整个项目的全部章节自动识别人物/关系/世界观/伏笔（长文自动分批，去重入库）。"""
    try:
        result = extract_project(db, project_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ConsistencyCheckError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return result


@router.post("/chapters/{chapter_id}/extract", response_model=ExtractResult)
def extract_from_chapter(
    project_id: int, chapter_id: int, db: Session = Depends(get_db)
):
    """从指定章节正文自动识别人物/关系/世界观/伏笔并写库（去重）。"""
    chapter = _get_chapter_or_404(db, project_id, chapter_id)
    try:
        result = extract_entities(db, project_id, chapter.content or "")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ConsistencyCheckError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return result


@router.post("/extract", response_model=ExtractResult)
def extract_from_text(
    project_id: int, payload: ExtractRequest, db: Session = Depends(get_db)
):
    """从任意传入文本（如用户手动选中的段落）识别并写入设定。"""
    try:
        result = extract_entities(db, project_id, payload.text or "")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ConsistencyCheckError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return result


@router.get("/issues", response_model=list[ConsistencyIssueOut])
def list_issues(
    project_id: int,
    status: Optional[str] = Query(None, description="按 status 筛选：open/resolved/ignored"),
    db: Session = Depends(get_db),
):
    query = db.query(ConsistencyIssue).filter(
        ConsistencyIssue.project_id == project_id
    )
    if status:
        if status not in _VALID_STATUS:
            raise HTTPException(
                status_code=400,
                detail=f"非法 status: {status!r}，仅支持 {sorted(_VALID_STATUS)}",
            )
        query = query.filter(ConsistencyIssue.status == status)
    return query.order_by(ConsistencyIssue.detected_at.desc()).all()


@router.put("/issues/{issue_id}/status", response_model=ConsistencyIssueOut)
def update_issue_status(
    project_id: int,
    issue_id: int,
    payload: ConsistencyIssueStatusUpdate,
    db: Session = Depends(get_db),
):
    if payload.status not in _VALID_STATUS:
        raise HTTPException(
            status_code=400,
            detail=f"非法 status: {payload.status!r}，仅支持 {sorted(_VALID_STATUS)}",
        )
    issue = db.get(ConsistencyIssue, issue_id)
    if issue is None or issue.project_id != project_id:
        raise HTTPException(status_code=404, detail=f"问题 {issue_id} 不存在")
    issue.status = payload.status
    db.commit()
    db.refresh(issue)
    return issue
