import re
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

# Standard email shape: local part, @, domain with at least one dot, and a
# TLD of two or more characters. The demo account uses a reserved .local
# domain, so it is allowed explicitly below.
_EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")


def _is_valid_email(email: str) -> bool:
    if email == "demo@vaultora.local":
        return True
    return bool(_EMAIL_PATTERN.fullmatch(email))


def normalize_email(email: str) -> str:
    return email.strip().lower()


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Name must not be blank")
        return cleaned

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        normalized = normalize_email(value)
        if not _is_valid_email(normalized):
            raise ValueError("value is not a valid email address")
        return normalized


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        normalized = normalize_email(value)
        if not _is_valid_email(normalized):
            raise ValueError("value is not a valid email address")
        return normalized


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    created_at: datetime
    updated_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
