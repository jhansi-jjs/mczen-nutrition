import os
import sys
import tempfile

# Configure isolated SQLite test database BEFORE importing app modules
_tmp_db = os.path.join(tempfile.gettempdir(), "mczen_pytest.db")
if os.path.exists(_tmp_db):
    os.remove(_tmp_db)

os.environ["DB_MODE"] = "sqlite"
os.environ["SQLITE_DB_PATH"] = _tmp_db
os.environ["GEMINI_API_KEY"] = ""
os.environ["GROQ_API_KEY"] = ""
os.environ["OPENAI_API_KEY"] = ""

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

import pytest
from fastapi.testclient import TestClient
from database import Base, SessionLocal, engine
from main import app
from seed_knowledge import ensure_seeded


@pytest.fixture(scope="session", autouse=True)
def setup_test_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        ensure_seeded(db, force_reseed=True)
    finally:
        db.close()
    yield
    engine.dispose()
    if os.path.exists(_tmp_db):
        try:
            os.remove(_tmp_db)
        except OSError:
            pass


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


def register_and_login(client: TestClient, email: str, password: str, role: str = "PATIENT"):
    reg = client.post("/auth/register", json={"email": email, "password": password, "role": role})
    assert reg.status_code in (201, 400)
    login = client.post(
        "/auth/login",
        data={"username": email, "password": password},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    assert login.status_code == 200
    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
