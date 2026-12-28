from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker

import app.models  # noqa: F401  # Register model metadata
from app.api.deps import get_db
from app.core.config import settings
from app.core.database import Base
from main import app

# Use a dedicated test signing key so tests do not depend on the real secret.
settings.SECRET_KEY = "test-secret-key-only-for-pytest-0123456789abcdef"

_dev_url = make_url(settings.DATABASE_URL)
TEST_DATABASE_URL = _dev_url.set(database="vaultora_test_db")

# Safety guard: tests must never touch the development database.
if TEST_DATABASE_URL.database == "vaultora_dev_db" or not (
    TEST_DATABASE_URL.database or ""
).endswith("_test_db"):
    raise RuntimeError(
        "Refusing to run tests: target database is not a dedicated *_test_db database"
    )

test_engine = create_engine(TEST_DATABASE_URL, pool_pre_ping=True)
TestingSessionLocal = sessionmaker(bind=test_engine, autoflush=False, autocommit=False)


@pytest.fixture(scope="session", autouse=True)
def setup_database() -> Generator[None, None, None]:
    Base.metadata.create_all(bind=test_engine)
    yield
    Base.metadata.drop_all(bind=test_engine)
    test_engine.dispose()


@pytest.fixture(autouse=True)
def clean_users(setup_database: None) -> Generator[None, None, None]:
    yield
    with test_engine.begin() as conn:
        conn.execute(text("DELETE FROM budgets"))
        conn.execute(text("DELETE FROM transactions"))
        conn.execute(text("DELETE FROM categories"))
        conn.execute(text("DELETE FROM users"))


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture()
def client() -> Generator[TestClient, None, None]:
    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
