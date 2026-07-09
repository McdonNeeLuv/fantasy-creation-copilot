"""端到端 API 测试（使用 FastAPI TestClient，独立临时 SQLite，不污染开发库）。

运行：
    cd backend
    .venv/Scripts/python -m pytest -v      (Windows)
    python -m pytest -v                     (macOS/Linux)
"""

import io

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.main import app
from app.services import consistency_checker


# --- 独立测试数据库 --------------------------------------------------------
@pytest.fixture()
def client(tmp_path):
    db_file = tmp_path / "test.db"
    engine = create_engine(
        f"sqlite:///{db_file.as_posix()}", connect_args={"check_same_thread": False}
    )
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


# --- Project ---------------------------------------------------------------
def test_project_crud(client):
    r = client.post("/api/projects", json={"title": "测试小说", "genre": "玄幻"})
    assert r.status_code == 201, r.text
    pid = r.json()["id"]

    assert client.get("/api/projects").json()[0]["title"] == "测试小说"
    assert client.get(f"/api/projects/{pid}").json()["genre"] == "玄幻"

    r = client.put(f"/api/projects/{pid}", json={"logline": "少年逆袭"})
    assert r.json()["logline"] == "少年逆袭"

    assert client.delete(f"/api/projects/{pid}").status_code == 204
    assert client.get(f"/api/projects/{pid}").status_code == 404


def _new_project(client) -> int:
    return client.post("/api/projects", json={"title": "P"}).json()["id"]


# --- Chapter + upload ------------------------------------------------------
def test_chapter_crud_and_upload(client):
    pid = _new_project(client)

    r = client.post(
        f"/api/projects/{pid}/chapters",
        json={"title": "第一章", "content": "少年 张三 出场 了"},
    )
    assert r.status_code == 201, r.text
    ch = r.json()
    assert ch["order"] == 1
    assert ch["word_count"] == len("少年张三出场了")

    cid = ch["id"]
    r = client.put(f"/api/projects/{pid}/chapters/{cid}", json={"content": "改短"})
    assert r.json()["word_count"] == 2

    # 批量上传 TXT（正文不含章节标题，走文件名作标题）：
    # 一个 UTF-8，一个 GBK，验证编码兼容 + 按文件名排序
    files = [
        ("files", ("02章.txt", io.BytesIO("这是utf8正文内容".encode("utf-8")), "text/plain")),
        ("files", ("01章.txt", io.BytesIO("这是gbk正文内容".encode("gbk")), "text/plain")),
    ]
    r = client.post(f"/api/projects/{pid}/chapters/upload", files=files)
    assert r.status_code == 201, r.text
    uploaded = r.json()
    # 按文件名排序：01 在前
    assert [u["title"] for u in uploaded] == ["01章", "02章"]
    assert "gbk正文内容" in uploaded[0]["content"]

    # 列表现在应有 3 章
    assert len(client.get(f"/api/projects/{pid}/chapters").json()) == 3

    assert client.delete(f"/api/projects/{pid}/chapters/{cid}").status_code == 204


# --- Character -------------------------------------------------------------
def test_character_crud(client):
    pid = _new_project(client)
    r = client.post(
        f"/api/projects/{pid}/characters",
        json={"name": "张三", "role": "主角", "attributes": {"等级": 1, "年龄": 16}},
    )
    assert r.status_code == 201, r.text
    ch_id = r.json()["id"]
    assert r.json()["attributes"]["等级"] == 1

    r = client.put(
        f"/api/projects/{pid}/characters/{ch_id}",
        json={"attributes": {"等级": 5, "年龄": 16}},
    )
    assert r.json()["attributes"]["等级"] == 5
    assert client.delete(f"/api/projects/{pid}/characters/{ch_id}").status_code == 204


# --- WorldSetting ----------------------------------------------------------
def test_world_setting_crud(client):
    pid = _new_project(client)
    r = client.post(
        f"/api/projects/{pid}/world-settings",
        json={"category": "势力", "title": "青云宗", "content": "第一大宗门"},
    )
    assert r.status_code == 201, r.text
    sid = r.json()["id"]
    r = client.put(
        f"/api/projects/{pid}/world-settings/{sid}", json={"content": "已没落"}
    )
    assert r.json()["content"] == "已没落"
    assert client.delete(f"/api/projects/{pid}/world-settings/{sid}").status_code == 204


# --- Foreshadow + resolve --------------------------------------------------
def test_foreshadow_crud_and_resolve(client):
    pid = _new_project(client)
    chapter = client.post(
        f"/api/projects/{pid}/chapters", json={"title": "伏笔回收章", "content": "x"}
    ).json()

    r = client.post(
        f"/api/projects/{pid}/foreshadows",
        json={"description": "神秘玉佩来历不明"},
    )
    assert r.status_code == 201, r.text
    fid = r.json()["id"]
    assert r.json()["status"] == "planted"

    r = client.put(
        f"/api/projects/{pid}/foreshadows/{fid}/resolve",
        json={"resolved_chapter_id": chapter["id"], "notes": "玉佩是母亲遗物"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "resolved"
    assert r.json()["resolved_chapter_id"] == chapter["id"]

    # 回收到不存在的章节 -> 400
    r = client.put(
        f"/api/projects/{pid}/foreshadows/{fid}/resolve",
        json={"resolved_chapter_id": 999999},
    )
    assert r.status_code == 400


# --- Analyze 无 Key -> 400 而非 500 ---------------------------------------
def test_analyze_without_api_key_returns_400(client, monkeypatch):
    """未配置任何真实 API Key 时，/analyze 必须返回清晰 400，而不是 500 崩溃。

    直接模拟 factory 因缺少 Key 抛出的 ValueError，不依赖开发机是否存在 .env。
    """

    def _raise_missing_key(db):
        raise ValueError(
            "尚未配置 API Key。请点击左下角「设置」填写，或在 backend/.env 中配置。"
        )

    monkeypatch.setattr(consistency_checker, "make_provider", _raise_missing_key)

    pid = _new_project(client)
    chapter = client.post(
        f"/api/projects/{pid}/chapters", json={"title": "第一章", "content": "内容"}
    ).json()

    r = client.post(f"/api/projects/{pid}/chapters/{chapter['id']}/analyze")
    assert r.status_code == 400, r.text
    # 提示信息应引导用户去配置
    assert ".env" in r.json()["detail"] or "配置" in r.json()["detail"]


# --- Analyze 正常路径（用假的 Provider 打桩，验证解析+入库）----------------
def test_analyze_with_stub_provider(client, monkeypatch):
    class StubProvider:
        def chat(self, system, prompt, max_tokens=4000):
            # 故意用 markdown 包裹，验证防御性解析能剥掉围栏
            return (
                "```json\n"
                '[{"issue_type":"number","description":"张三年龄前后矛盾",'
                '"severity":"high"}]\n```'
            )

    monkeypatch.setattr(
        consistency_checker, "make_provider", lambda db: StubProvider()
    )

    pid = _new_project(client)
    chapter = client.post(
        f"/api/projects/{pid}/chapters",
        json={"title": "第一章", "content": "张三今年二十岁"},
    ).json()

    r = client.post(f"/api/projects/{pid}/chapters/{chapter['id']}/analyze")
    assert r.status_code == 200, r.text
    issues = r.json()
    assert len(issues) == 1
    assert issues[0]["issue_type"] == "number"
    assert issues[0]["severity"] == "high"

    # 应已写入库，可通过 issues 列表查到
    all_issues = client.get(f"/api/projects/{pid}/issues").json()
    assert len(all_issues) == 1

    # 更新状态
    iid = all_issues[0]["id"]
    r = client.put(
        f"/api/projects/{pid}/issues/{iid}/status", json={"status": "resolved"}
    )
    assert r.json()["status"] == "resolved"
    # 按 status 筛选
    assert len(client.get(f"/api/projects/{pid}/issues?status=open").json()) == 0
    assert len(client.get(f"/api/projects/{pid}/issues?status=resolved").json()) == 1


# --- #2 章节自动拆分 -------------------------------------------------------
def test_chapter_split_unit():
    from app.services.chapter_split import split_into_chapters

    text = "第一章 开端\n正文一\n第二章 发展\n正文二\n序章内容忽略"
    parts = split_into_chapters(text)
    titles = [p["title"] for p in parts]
    assert "第一章 开端" in titles and "第二章 发展" in titles
    # 无标题文本 -> 单章
    single = split_into_chapters("这是一段没有任何章节标题的普通文字。")
    assert len(single) == 1


def test_upload_auto_split(client):
    import io

    pid = _new_project(client)
    novel = "第一章 相遇\n他们相遇了。\n第二章 别离\n他们分开了。\n第三章 重逢\n他们又见面了。"
    files = [("files", ("全本.txt", io.BytesIO(novel.encode("utf-8")), "text/plain"))]
    r = client.post(f"/api/projects/{pid}/chapters/upload", files=files)
    assert r.status_code == 201, r.text
    created = r.json()
    # 一个文件 -> 自动拆成 3 章
    assert len(created) == 3
    assert [c["title"] for c in created] == ["第一章 相遇", "第二章 别离", "第三章 重逢"]

    # auto_split=false -> 整篇一章
    files2 = [("files", ("全本2.txt", io.BytesIO(novel.encode("utf-8")), "text/plain"))]
    r2 = client.post(
        f"/api/projects/{pid}/chapters/upload?auto_split=false", files=files2
    )
    assert len(r2.json()) == 1


# --- #3 LLM 设置 -----------------------------------------------------------
def test_llm_settings_save_and_mask(client):
    # 初始未配置
    r = client.get("/api/settings/llm")
    assert r.status_code == 200

    r = client.put(
        "/api/settings/llm",
        json={
            "llm_provider": "openai_compatible",
            "llm_base_url": "https://api.deepseek.com/v1",
            "llm_api_key": "sk-secret-1234567890",
            "llm_model": "deepseek-chat",
        },
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["configured"] is True
    # Key 必须打码，不能明文回显
    assert "sk-secret-1234567890" not in str(body)
    assert body["llm_api_key_masked"].startswith("sk-s")
    assert body["sources"]["llm_api_key"] == "database"


# --- #4 设定提取（stub provider）-----------------------------------------
def test_extract_entities_with_stub(client, monkeypatch):
    from app.services import extractor

    class StubProvider:
        def chat(self, system, prompt, max_tokens=4000):
            return (
                '{"characters":[{"name":"李四","role":"主角","attributes":{"年龄":"20"}}],'
                '"relationships":[{"source":"李四","target":"王五","relation":"师徒"}],'
                '"world_settings":[{"category":"势力","title":"天机阁","content":"情报组织"}],'
                '"foreshadows":[{"description":"李四的身世之谜"}]}'
            )

    monkeypatch.setattr(extractor, "make_provider", lambda db: StubProvider())

    pid = _new_project(client)
    chapter = client.post(
        f"/api/projects/{pid}/chapters",
        json={"title": "第一章", "content": "李四拜王五为师。"},
    ).json()

    r = client.post(f"/api/projects/{pid}/chapters/{chapter['id']}/extract")
    assert r.status_code == 200, r.text
    res = r.json()
    assert len(res["characters"]) == 1 and res["characters"][0]["name"] == "李四"
    assert len(res["relationships"]) == 1
    assert len(res["world_settings"]) == 1
    assert len(res["foreshadows"]) == 1

    # 已写入库 + 去重：再次提取同样内容不应重复创建
    r2 = client.post(f"/api/projects/{pid}/chapters/{chapter['id']}/extract")
    assert len(r2.json()["characters"]) == 0
    assert len(client.get(f"/api/projects/{pid}/characters").json()) == 1
    assert len(client.get(f"/api/projects/{pid}/relations").json()) == 1


# --- #5 新建项目带第一章 + 导出 -------------------------------------------
def test_create_project_with_first_chapter(client):
    r = client.post(
        "/api/projects",
        json={
            "title": "我的新小说",
            "first_chapter_order": 1,
            "first_chapter_title": "第一章 启程",
            "first_chapter_content": "故事从这里开始。",
        },
    )
    assert r.status_code == 201, r.text
    pid = r.json()["id"]
    chapters = client.get(f"/api/projects/{pid}/chapters").json()
    assert len(chapters) == 1
    assert chapters[0]["title"] == "第一章 启程"


def test_export_txt_and_docx(client):
    pid = _new_project(client)
    for i in range(1, 4):
        client.post(
            f"/api/projects/{pid}/chapters",
            json={"title": f"第{i}章", "content": f"第{i}章的正文内容。"},
        )
    chs = client.get(f"/api/projects/{pid}/chapters").json()

    # 全本 txt
    r = client.get(f"/api/projects/{pid}/export?format=txt")
    assert r.status_code == 200
    assert "第1章的正文内容" in r.content.decode("utf-8")

    # 只导出第 1、3 章的 docx
    ids = f"{chs[0]['id']},{chs[2]['id']}"
    r = client.get(f"/api/projects/{pid}/export?format=docx&chapters={ids}")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith(
        "application/vnd.openxmlformats"
    )
    # 校验是合法 docx 且只含所选章节
    import io

    from docx import Document

    doc = Document(io.BytesIO(r.content))
    text = "\n".join(p.text for p in doc.paragraphs)
    assert "第1章的正文内容" in text and "第3章的正文内容" in text
    assert "第2章的正文内容" not in text


def test_volume_upload_and_grouping(client):
    import io

    pid = _new_project(client)
    novel = "第一卷 风起\n第一章 出发\n甲\n第二章 遇敌\n乙\n第二卷 云涌\n第三章 突破\n丙"
    files = [("files", ("book.txt", io.BytesIO(novel.encode("utf-8")), "text/plain"))]
    r = client.post(f"/api/projects/{pid}/chapters/upload", files=files)
    assert r.status_code == 201, r.text
    vols = client.get(f"/api/projects/{pid}/volumes").json()
    assert [v["title"] for v in vols] == ["第一卷 风起", "第二卷 云涌"]
    chs = r.json()
    grouped = {}
    for c in chs:
        grouped.setdefault(c["volume_id"], []).append(c["title"])
    assert len(grouped[vols[0]["id"]]) == 2  # 第一/二章
    assert grouped[vols[1]["id"]] == ["第三章 突破"]

    # move 第三章 into volume 1 via reorder with volume_id
    ch3 = next(c for c in chs if "第三章" in c["title"])
    items = [{"id": c["id"], "order": c["order"], "volume_id": vols[0]["id"] if c["id"] == ch3["id"] else c["volume_id"]} for c in chs]
    r = client.put(f"/api/projects/{pid}/chapters/reorder", json=items)
    moved = next(c for c in r.json() if c["id"] == ch3["id"])
    assert moved["volume_id"] == vols[0]["id"]

    # delete volume 1 -> its chapters become 未分卷 (volume_id null)
    assert client.delete(f"/api/projects/{pid}/volumes/{vols[0]['id']}").status_code == 204
    after = client.get(f"/api/projects/{pid}/chapters").json()
    assert all(c["volume_id"] != vols[0]["id"] for c in after)


def test_whole_project_analyze_and_extract(client, monkeypatch):
    from app.services import consistency_checker, extractor

    class StubProvider:
        def chat(self, system, prompt, max_tokens=4000):
            if "伏笔" in prompt and "relationships" in prompt:
                return '{"characters":[{"name":"赵六"}],"relationships":[],"world_settings":[],"foreshadows":[]}'
            return '[{"issue_type":"timeline","description":"全文时间线矛盾","severity":"medium"}]'

    monkeypatch.setattr(consistency_checker, "make_provider", lambda db: StubProvider())
    monkeypatch.setattr(extractor, "make_provider", lambda db: StubProvider())

    pid = _new_project(client)
    for i in range(1, 3):
        client.post(f"/api/projects/{pid}/chapters", json={"title": f"第{i}章", "content": f"内容{i}赵六出场"})

    r = client.post(f"/api/projects/{pid}/analyze")
    assert r.status_code == 200, r.text
    assert len(r.json()) == 1 and r.json()[0]["issue_type"] == "timeline"

    r = client.post(f"/api/projects/{pid}/extract-all")
    assert r.status_code == 200, r.text
    assert any(c["name"] == "赵六" for c in r.json()["characters"])


def test_foreshadow_ai_suggestion(client, monkeypatch):
    from app.services import consistency_checker

    class StubProvider:
        def chat(self, system, prompt, max_tokens=4000):
            return "建议在第5章附近回收：让主角偶然发现玉佩铭文，自然引出身世。"

    monkeypatch.setattr(consistency_checker, "make_provider", lambda db: StubProvider())

    pid = _new_project(client)
    ch = client.post(f"/api/projects/{pid}/chapters", json={"title": "第一章", "content": "玉佩来历不明"}).json()
    fs = client.post(
        f"/api/projects/{pid}/foreshadows",
        json={"description": "神秘玉佩", "planted_chapter_id": ch["id"]},
    ).json()

    r = client.post(f"/api/projects/{pid}/foreshadows/{fs['id']}/suggest")
    assert r.status_code == 200, r.text
    assert "回收" in r.json()["suggestion"]

    # 未配置 key -> 400（用真实 factory 模拟）
    def _raise(db):
        raise ValueError("尚未配置 API Key。请点击左下角「设置」填写。")

    monkeypatch.setattr(consistency_checker, "make_provider", _raise)
    r = client.post(f"/api/projects/{pid}/foreshadows/{fs['id']}/suggest")
    assert r.status_code == 400


def test_relations_crud(client):
    pid = _new_project(client)
    r = client.post(
        f"/api/projects/{pid}/relations",
        json={"source_name": "张三", "target_name": "李四", "relation": "兄弟"},
    )
    assert r.status_code == 201, r.text
    rid = r.json()["id"]
    r = client.put(
        f"/api/projects/{pid}/relations/{rid}", json={"relation": "结拜兄弟"}
    )
    assert r.json()["relation"] == "结拜兄弟"
    assert client.delete(f"/api/projects/{pid}/relations/{rid}").status_code == 204
