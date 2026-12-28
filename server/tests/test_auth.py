from datetime import timedelta
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import create_access_token
from app.models.user import User

REGISTER_URL = "/api/v1/auth/register"
LOGIN_URL = "/api/v1/auth/login"
ME_URL = "/api/v1/auth/me"


def make_user(**overrides: Any) -> dict[str, str]:
    data: dict[str, str] = {
        "name": "Alice Kumar",
        "email": "alice@example.com",
        "password": "StrongPass123",
    }
    data.update(overrides)
    return data


def register(client: TestClient, **overrides: Any) -> dict[str, Any]:
    response = client.post(REGISTER_URL, json=make_user(**overrides))
    assert response.status_code == 201, response.text
    return response.json()


def login(client: TestClient, email: str, password: str) -> dict[str, Any]:
    response = client.post(LOGIN_URL, json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return response.json()


def auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_register_success_returns_user_without_password_fields(client: TestClient) -> None:
    response = client.post(REGISTER_URL, json=make_user())

    assert response.status_code == 201
    body = response.json()
    assert set(body.keys()) == {"id", "name", "email", "created_at", "updated_at"}
    assert body["name"] == "Alice Kumar"
    assert body["email"] == "alice@example.com"
    assert "password" not in body
    assert "password_hash" not in body


def test_register_normalizes_email_and_name(client: TestClient) -> None:
    body = register(client, name="  Alice Kumar  ", email="Alice.Kumar@Example.COM")
    assert body["name"] == "Alice Kumar"
    assert body["email"] == "alice.kumar@example.com"


def test_login_trims_whitespace_padded_email(client: TestClient) -> None:
    register(client, email="alice@example.com")
    body = login(client, "  ALICE@Example.com  ", "StrongPass123")
    assert body["user"]["email"] == "alice@example.com"


def test_register_rejects_duplicate_email_case_insensitively(client: TestClient) -> None:
    register(client, email="alice@example.com")
    response = client.post(REGISTER_URL, json=make_user(email="ALICE@EXAMPLE.COM"))

    assert response.status_code == 409
    assert response.json()["detail"] == "An account with this email already exists"


def test_register_validation_errors(client: TestClient) -> None:
    bad_email = client.post(REGISTER_URL, json=make_user(email="not-an-email"))
    short_password = client.post(REGISTER_URL, json=make_user(password="short"))
    blank_name = client.post(REGISTER_URL, json=make_user(name="   "))

    assert bad_email.status_code == 422
    assert short_password.status_code == 422
    assert blank_name.status_code == 422


def test_password_is_hashed_in_database(client: TestClient, db_session: Session) -> None:
    register(client, password="StrongPass123")

    user = db_session.scalar(select(User).where(User.email == "alice@example.com"))
    assert user is not None
    assert user.password_hash != "StrongPass123"
    assert user.password_hash.startswith("$argon2id$")


def test_login_success_returns_jwt_and_user_without_hash(client: TestClient) -> None:
    register(client)
    body = login(client, "alice@example.com", "StrongPass123")

    assert set(body.keys()) == {"access_token", "token_type", "user"}
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert set(body["user"].keys()) == {"id", "name", "email", "created_at", "updated_at"}
    assert "password_hash" not in body["user"]


def test_login_accepts_email_different_case(client: TestClient) -> None:
    register(client)
    body = login(client, "ALICE@Example.com", "StrongPass123")
    assert body["user"]["email"] == "alice@example.com"


def test_login_rejects_incorrect_password(client: TestClient) -> None:
    register(client)
    response = client.post(
        LOGIN_URL, json={"email": "alice@example.com", "password": "WrongPassword123"}
    )
    assert response.status_code == 401
    assert response.json()["detail"] == "Incorrect email or password"


def test_login_rejects_unknown_email(client: TestClient) -> None:
    response = client.post(
        LOGIN_URL, json={"email": "nobody@example.com", "password": "StrongPass123"}
    )
    assert response.status_code == 401


def test_me_returns_current_user_with_valid_token(client: TestClient) -> None:
    created = register(client)
    token = login(client, "alice@example.com", "StrongPass123")["access_token"]

    response = client.get(ME_URL, headers=auth_header(token))

    assert response.status_code == 200
    body = response.json()
    assert body["id"] == created["id"]
    assert body["email"] == created["email"]
    assert body["name"] == created["name"]
    assert set(body.keys()) == {"id", "name", "email", "created_at", "updated_at"}


def test_me_requires_authentication(client: TestClient) -> None:
    response = client.get(ME_URL)
    assert response.status_code == 401
    assert response.headers.get("www-authenticate") == "Bearer"


def test_me_rejects_invalid_token(client: TestClient) -> None:
    response = client.get(ME_URL, headers=auth_header("not-a-valid-token"))
    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid authentication token"


def test_me_rejects_token_with_wrong_signature(client: TestClient) -> None:
    import jwt

    token = jwt.encode(
        {"sub": "1"},
        "wrong-secret-key-used-only-in-pytest-0123456789",
        algorithm="HS256",
    )
    response = client.get(ME_URL, headers=auth_header(token))
    assert response.status_code == 401


def test_me_rejects_expired_token(client: TestClient) -> None:
    created = register(client)
    token = create_access_token(subject=str(created["id"]), expires_delta=timedelta(seconds=-1))

    response = client.get(ME_URL, headers=auth_header(token))

    assert response.status_code == 401
    assert response.json()["detail"] == "Authentication token has expired"


def test_me_rejects_token_for_missing_user(client: TestClient) -> None:
    token = create_access_token(subject="999999")
    response = client.get(ME_URL, headers=auth_header(token))
    assert response.status_code == 401


def test_error_responses_never_expose_password_hash(client: TestClient) -> None:
    duplicate = client.post(REGISTER_URL, json=make_user(email="not-an-email"))
    failed_login = client.post(
        LOGIN_URL, json={"email": "alice@example.com", "password": "WrongPassword123"}
    )
    for response in (duplicate, failed_login):
        assert "password_hash" not in response.text
