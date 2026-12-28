from datetime import timedelta

import jwt
import pytest

from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)


def test_hash_password_uses_argon2id() -> None:
    hashed = hash_password("correct-horse-battery")
    assert hashed != "correct-horse-battery"
    assert hashed.startswith("$argon2id$")


def test_hash_password_is_salted() -> None:
    first = hash_password("same-password-123")
    second = hash_password("same-password-123")
    assert first != second


def test_verify_password_accepts_correct_and_rejects_wrong() -> None:
    hashed = hash_password("correct-horse-battery")
    assert verify_password("correct-horse-battery", hashed) is True
    assert verify_password("wrong-password", hashed) is False


def test_verify_password_handles_invalid_hash() -> None:
    assert verify_password("anything", "not-a-valid-hash") is False


def test_access_token_round_trip_and_fifteen_minute_expiry() -> None:
    token = create_access_token(subject="42")
    payload = decode_access_token(token)
    assert payload["sub"] == "42"
    assert payload["exp"] - payload["iat"] == 15 * 60


def test_expired_token_is_rejected() -> None:
    token = create_access_token(subject="42", expires_delta=timedelta(seconds=-1))
    with pytest.raises(jwt.ExpiredSignatureError):
        decode_access_token(token)


def test_token_with_wrong_signature_is_rejected() -> None:
    token = jwt.encode(
        {"sub": "42", "exp": 9999999999},
        "another-secret-key-used-only-in-pytest-0123456789",
        algorithm="HS256",
    )
    with pytest.raises(jwt.InvalidTokenError):
        decode_access_token(token)
