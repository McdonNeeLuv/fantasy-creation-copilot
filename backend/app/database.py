"""SQLAlchemy 数据库连接与会话管理。

默认使用 SQLite，数据库文件放在 backend/novel_studio.db（相对路径，跨平台）。
可通过 .env 里的 DATABASE_URL 覆盖，接入其它数据库。
"""

from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

from .config import BACKEND_DIR, get_settings

settings = get_settings()

# 默认 SQLite 文件位于 backend/ 目录下，使用相对/可移植路径
if settings.database_url:
    DATABASE_URL = settings.database_url
else:
    db_path = Path(BACKEND_DIR) / "novel_studio.db"
    # as_posix() 保证 Windows / *nix 下的 URL 斜杠一致
    DATABASE_URL = f"sqlite:///{db_path.as_posix()}"

# check_same_thread 仅对 SQLite 有意义，FastAPI 多线程访问需要它
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    """FastAPI 依赖注入用的数据库会话生成器。"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """建表（若不存在）。启动时调用。"""
    # 确保模型已被导入并注册到 Base.metadata
    from . import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    _migrate_sqlite_add_columns()


# 随功能迭代新增的列；对【已存在】的 SQLite 库做非破坏性补列，避免丢数据/丢配置。
# （全新库由 create_all 直接建成完整结构，此处不会重复添加。）
_SQLITE_ADDED_COLUMNS = {
    "chapters": {"volume_id": "INTEGER"},
    "characters": {"position_x": "REAL", "position_y": "REAL", "category": "VARCHAR(100)"},
    "character_relations": {
        "from_character_id": "INTEGER",
        "to_character_id": "INTEGER",
        "relation_label": "VARCHAR(255)",
    },
}


def _migrate_sqlite_add_columns() -> None:
    if not DATABASE_URL.startswith("sqlite"):
        return
    with engine.begin() as conn:
        for table, cols in _SQLITE_ADDED_COLUMNS.items():
            info = conn.exec_driver_sql(f"PRAGMA table_info({table})").fetchall()
            if not info:
                continue  # 表还不存在（全新库已由 create_all 建好，跳过）
            existing = {row[1] for row in info}
            for col, coltype in cols.items():
                if col not in existing:
                    conn.exec_driver_sql(
                        f"ALTER TABLE {table} ADD COLUMN {col} {coltype}"
                    )
