from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import hash_password, verify_password
from app.models.user import User
from app.schemas.auth import normalize_email
from app.services import category_service


class EmailAlreadyExistsError(Exception):
    """Raised when an account with the same normalized email already exists."""


class InvalidCredentialsError(Exception):
    """Raised when an email/password pair does not match a user."""


def get_user_by_email(db: Session, email: str) -> User | None:
    normalized = normalize_email(email)
    return db.scalar(select(User).where(User.email == normalized))


def get_user_by_id(db: Session, user_id: int) -> User | None:
    return db.get(User, user_id)


def register_user(db: Session, *, name: str, email: str, password: str) -> User:
    normalized_email = normalize_email(email)

    if get_user_by_email(db, normalized_email) is not None:
        raise EmailAlreadyExistsError("An account with this email already exists")

    user = User(
        name=name.strip(),
        email=normalized_email,
        password_hash=hash_password(password),
    )
    db.add(user)
    try:
        db.flush()
        category_service.ensure_default_categories(db, user.id)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise EmailAlreadyExistsError("An account with this email already exists") from exc

    db.refresh(user)
    return user


def authenticate_user(db: Session, *, email: str, password: str) -> User:
    user = get_user_by_email(db, email)
    if user is None or not verify_password(password, user.password_hash):
        raise InvalidCredentialsError("Incorrect email or password")
    return user
