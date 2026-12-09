import json
import os
import urllib.parse
from sqlalchemy import create_engine, text, Text
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.types import TypeDecorator
from pgvector.sqlalchemy import Vector
from core.config import settings
from core.logging import logger


class EmbeddingVector(TypeDecorator):
    """
    Dialect-agnostic vector column:
    - Uses pgvector's Vector(dim) on PostgreSQL
    - Uses JSON-encoded Text on SQLite (for local/offline & pytest environments)
    """

    impl = Text
    cache_ok = True

    def __init__(self, dim: int = 3072):
        super().__init__()
        self.dim = dim

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            return dialect.type_descriptor(Vector(self.dim))
        return dialect.type_descriptor(Text())

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if dialect.name == "postgresql":
            return value
        if isinstance(value, str):
            return value
        return json.dumps([float(x) for x in value])

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        if isinstance(value, str):
            return json.loads(value)
        return list(value)


def _build_postgres_url() -> str:
    encoded_password = urllib.parse.quote_plus(settings.POSTGRES_PASSWORD)
    return (
        f"postgresql://{settings.POSTGRES_USER}:{encoded_password}"
        f"@{settings.POSTGRES_SERVER}/{settings.POSTGRES_DB}"
    )


def _sqlite_url() -> str:
    base_dir = os.path.dirname(os.path.abspath(__file__))
    db_path = settings.SQLITE_DB_PATH
    if not os.path.isabs(db_path):
        db_path = os.path.join(base_dir, db_path)
    return f"sqlite:///{db_path}"


def _probe_postgres(url: str) -> bool:
    try:
        probe_engine = create_engine(
            url,
            connect_args={"connect_timeout": settings.POSTGRES_CONNECT_TIMEOUT},
        )
        with probe_engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        probe_engine.dispose()
        return True
    except Exception as exc:
        logger.warning("PostgreSQL unreachable (%s). Using fallback if enabled.", exc)
        return False


def create_configured_engine():
    mode = settings.DB_MODE.lower()
    if settings.DATABASE_URL:
        url = settings.DATABASE_URL
    elif mode == "sqlite":
        url = _sqlite_url()
    else:
        pg_url = _build_postgres_url()
        if mode == "auto" and not _probe_postgres(pg_url):
            logger.warning("Switching to local SQLite vector store: %s", _sqlite_url())
            url = _sqlite_url()
        else:
            url = pg_url

    if url.startswith("sqlite"):
        eng = create_engine(url, connect_args={"check_same_thread": False})
        backend = "sqlite"
    else:
        eng = create_engine(
            url,
            pool_pre_ping=True,
            connect_args={"connect_timeout": settings.POSTGRES_CONNECT_TIMEOUT},
        )
        backend = "postgresql"
    return eng, url, backend


engine, SQLALCHEMY_DATABASE_URL, ACTIVE_DB_BACKEND = create_configured_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
