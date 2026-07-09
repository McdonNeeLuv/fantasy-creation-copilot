"""把一整篇小说文本按「章节标题」自动切分成多个章节。

识别常见的中文/英文章节标题行，例如：
    第一章  /  第1章  /  第 十二 章 归来  /  第一回  /  卷一
    序章 / 楔子 / 尾声 / 后记 / 番外
    Chapter 1 / CHAPTER XII
标题必须独占一行（前后允许空白）。若识别不到任何标题，则整篇作为一章返回。
"""

import re

# 章 / 回 / 节 + 中文或阿拉伯数字，可带其后的小标题
_CN_NUM = r"[0-9〇零一二三四五六七八九十百千两]+"
_HEADING_PATTERNS = [
    re.compile(rf"^\s*第\s*{_CN_NUM}\s*[章回节](?:\s*[:：、.\-]?\s*.*)?$"),
    re.compile(r"^\s*(?:序章|序言|楔子|引子|尾声|终章|后记|番外|卷首语)(?:\s*.*)?$"),
    re.compile(r"^\s*chapter\s+[0-9ivxlcdm]+\b.*$", re.IGNORECASE),
]

# 卷 / 部 / 篇 标题
_VOLUME_PATTERNS = [
    re.compile(rf"^\s*第\s*{_CN_NUM}\s*[卷部篇](?:\s*[:：、.\-]?\s*.*)?$"),
    re.compile(rf"^\s*卷\s*{_CN_NUM}(?:\s*[:：、.\-]?\s*.*)?$"),
    re.compile(r"^\s*(?:volume|book|part)\s+[0-9ivxlcdm]+\b.*$", re.IGNORECASE),
]

_MAX_HEADING_LEN = 40  # 过长的行不太可能是标题，避免把正文误判为标题


def _matches(line: str, patterns) -> bool:
    stripped = line.strip()
    if not stripped or len(stripped) > _MAX_HEADING_LEN:
        return False
    return any(p.match(stripped) for p in patterns)


def _is_heading(line: str) -> bool:
    return _matches(line, _HEADING_PATTERNS)


def _is_volume_heading(line: str) -> bool:
    return _matches(line, _VOLUME_PATTERNS)


def is_volume_title(text: str) -> bool:
    """判断一个字符串（如文件名）是否像卷标题。"""
    return _matches(text, _VOLUME_PATTERNS)


def split_into_chapters(text: str) -> list[dict]:
    """返回 [{"title": str, "content": str}, ...]。

    - 识别到标题：按标题切分，标题行作为该章 title，其后正文作为 content。
    - 标题前如有正文（如无题引言），单独作为一章「引言」。
    - 完全识别不到标题：返回单元素列表，title 为空，content 为全文。
    """
    if not text or not text.strip():
        return [{"title": "", "content": text or ""}]

    lines = text.splitlines()

    # 先判断整篇是否存在任何章节标题；没有则整篇作为一章（标题留空，交给调用方兜底）
    if not any(_is_heading(line) for line in lines):
        return [{"title": "", "content": text}]

    chapters: list[dict] = []
    current_title = None
    current_lines: list[str] = []

    def flush():
        content = "\n".join(current_lines).strip("\n")
        if current_title is None:
            # 首个标题之前的散文（无题引言），只有非空才保留
            if content.strip():
                chapters.append({"title": "引言", "content": content})
        else:
            chapters.append({"title": current_title, "content": content})

    for line in lines:
        if _is_heading(line):
            flush()
            current_title = line.strip()
            current_lines = []
        else:
            current_lines.append(line)
    flush()

    return chapters


def split_document(text: str) -> list[dict]:
    """把整篇文档解析为「卷 -> 章节」结构。

    返回形如：
        [{"title": "第一卷 风起" 或 None, "chapters": [{"title","content"}, ...]}, ...]
    - 识别到「第X卷」等卷标题时开新卷；卷标题之前的内容归入 title=None 的默认卷。
    - 完全没有卷标题时，返回单个 title=None 的卷。
    """
    if not text or not text.strip():
        return [{"title": None, "chapters": [{"title": "", "content": text or ""}]}]

    lines = text.splitlines()
    if not any(_is_volume_heading(ln) for ln in lines):
        return [{"title": None, "chapters": split_into_chapters(text)}]

    volumes: list[dict] = []
    current = {"title": None, "lines": []}

    def flush_volume():
        body = "\n".join(current["lines"]).strip("\n")
        if current["title"] is not None or body.strip():
            volumes.append(
                {"title": current["title"], "chapters": split_into_chapters(body)}
            )

    for line in lines:
        if _is_volume_heading(line):
            flush_volume()
            current = {"title": line.strip(), "lines": []}
        else:
            current["lines"].append(line)
    flush_volume()

    return volumes or [{"title": None, "chapters": split_into_chapters(text)}]
