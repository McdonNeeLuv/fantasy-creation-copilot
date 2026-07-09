"""从上传文件中提取纯文本。

支持的格式（按扩展名分派）：
    .txt / .md / .text  纯文本，兼容 UTF-8 / UTF-8-BOM / GBK
    .docx               Word 文档（python-docx）
    .pdf                PDF（pypdf）

不支持的格式会抛出 UnsupportedFileType，路由层转成清晰的 400 提示。
说明：旧版二进制 .doc（Word 97-2003）需要平台相关工具，未内置支持，
      建议先用 Word/WPS 另存为 .docx 再上传。
"""

import io
from pathlib import PurePath

TEXT_EXTS = {".txt", ".md", ".markdown", ".text"}
SUPPORTED_EXTS = TEXT_EXTS | {".docx", ".pdf"}


class UnsupportedFileType(Exception):
    """上传了不支持的文件类型。"""


class FileExtractError(Exception):
    """文件解析失败（损坏 / 加密 / 依赖缺失等）。"""


def decode_text_bytes(raw: bytes) -> str:
    """兼容 UTF-8 / UTF-8-BOM / GBK 解码纯文本。"""
    for enc in ("utf-8-sig", "utf-8", "gbk"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    # 兜底：替换非法字符而不是崩溃
    return raw.decode("utf-8", errors="replace")


def _extract_docx(raw: bytes) -> str:
    try:
        from docx import Document
    except ImportError as exc:  # pragma: no cover
        raise FileExtractError(
            "缺少 python-docx 依赖，请在 backend 目录执行 pip install -r requirements.txt"
        ) from exc
    try:
        doc = Document(io.BytesIO(raw))
    except Exception as exc:
        raise FileExtractError(f"无法解析 .docx 文件：{exc}") from exc
    return "\n".join(p.text for p in doc.paragraphs)


def _extract_pdf(raw: bytes) -> str:
    try:
        from pypdf import PdfReader
    except ImportError as exc:  # pragma: no cover
        raise FileExtractError(
            "缺少 pypdf 依赖，请在 backend 目录执行 pip install -r requirements.txt"
        ) from exc
    try:
        reader = PdfReader(io.BytesIO(raw))
    except Exception as exc:
        raise FileExtractError(f"无法解析 .pdf 文件：{exc}") from exc
    return "\n".join((page.extract_text() or "") for page in reader.pages)


def extract_text(filename: str, raw: bytes) -> str:
    """按扩展名提取文本。

    Raises:
        UnsupportedFileType: 扩展名不受支持。
        FileExtractError: 解析过程出错。
    """
    ext = PurePath(filename or "").suffix.lower()
    if ext in TEXT_EXTS or ext == "":
        return decode_text_bytes(raw)
    if ext == ".docx":
        return _extract_docx(raw)
    if ext == ".pdf":
        return _extract_pdf(raw)
    raise UnsupportedFileType(
        f"不支持的文件类型：{ext or '(无扩展名)'}。"
        f"目前支持：{', '.join(sorted(SUPPORTED_EXTS))}。"
        "（旧版 .doc 请先另存为 .docx 再上传）"
    )
