from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.budget import Budget
from app.models.category import Category, CategoryType
from app.models.transaction import Transaction
from app.schemas.category import normalize_category_name

DEFAULT_EXPENSE_CATEGORIES: tuple[str, ...] = (
    "Food & Dining",
    "Transportation",
    "Shopping",
    "Bills & Utilities",
    "Housing",
    "Healthcare",
    "Education",
    "Entertainment",
    "Travel",
    "Personal Care",
    "Other",
)

DEFAULT_INCOME_CATEGORIES: tuple[str, ...] = (
    "Salary",
    "Freelance",
    "Business",
    "Investments",
    "Gifts",
    "Other Income",
)

DEFAULT_CATEGORY_SPECS: tuple[tuple[str, str], ...] = tuple(
    (name, CategoryType.EXPENSE.value) for name in DEFAULT_EXPENSE_CATEGORIES
) + tuple((name, CategoryType.INCOME.value) for name in DEFAULT_INCOME_CATEGORIES)

NOT_FOUND_MESSAGE = "Category not found"
DUPLICATE_MESSAGE = "A category with this name already exists for this type"
DEFAULT_DELETE_MESSAGE = "Default categories cannot be deleted"
DEFAULT_UPDATE_MESSAGE = "Default categories cannot be modified"
CATEGORY_IN_USE_MESSAGE = "This category has transactions and cannot be deleted"
CATEGORY_BUDGET_IN_USE_MESSAGE = "This category has budgets and cannot be deleted"
CATEGORY_TYPE_LOCKED_MESSAGE = (
    "Category type cannot be changed while it has transactions"
)
CATEGORY_TYPE_BUDGET_LOCKED_MESSAGE = (
    "Category type cannot be changed while it has budgets"
)


class CategoryNotFoundError(Exception):
    """Raised when a category does not exist for the current user."""


class DuplicateCategoryError(Exception):
    """Raised when a user already has a category with the same name and type."""


class DefaultCategoryProtectedError(Exception):
    """Raised when an operation tries to change or delete a default category."""


class CategoryInUseError(Exception):
    """Raised when a category still has transactions and must be kept."""


def _transaction_count(db: Session, category_id: int) -> int:
    return (
        db.scalar(
            select(func.count())
            .select_from(Transaction)
            .where(Transaction.category_id == category_id)
        )
        or 0
    )


def ensure_default_categories(db: Session, user_id: int) -> list[Category]:
    """Create any missing default categories for a user.

    Safe to call repeatedly: existing categories with the same normalized
    name and type are skipped. The caller controls the transaction.
    """
    existing_rows = db.execute(
        select(func.lower(Category.name), Category.type).where(Category.user_id == user_id)
    ).all()
    existing = {(name.lower(), category_type) for name, category_type in existing_rows}

    created: list[Category] = []
    for name, category_type in DEFAULT_CATEGORY_SPECS:
        key = (name.lower(), category_type)
        if key in existing:
            continue
        category = Category(user_id=user_id, name=name, type=category_type, is_default=True)
        db.add(category)
        created.append(category)
        existing.add(key)

    if created:
        db.flush()
    return created


def _get_owned_category(db: Session, user_id: int, category_id: int) -> Category:
    category = db.scalar(
        select(Category).where(Category.id == category_id, Category.user_id == user_id)
    )
    if category is None:
        raise CategoryNotFoundError(NOT_FOUND_MESSAGE)
    return category


def _duplicate_exists(
    db: Session,
    *,
    user_id: int,
    name: str,
    category_type: str,
    exclude_id: int | None = None,
) -> bool:
    stmt = select(Category.id).where(
        Category.user_id == user_id,
        Category.type == category_type,
        func.lower(Category.name) == name.lower(),
    )
    if exclude_id is not None:
        stmt = stmt.where(Category.id != exclude_id)
    return db.scalar(stmt) is not None


def list_categories(
    db: Session, user_id: int, category_type: CategoryType | None = None
) -> list[Category]:
    stmt = select(Category).where(Category.user_id == user_id)
    if category_type is not None:
        stmt = stmt.where(Category.type == category_type.value)
    stmt = stmt.order_by(Category.is_default.desc(), Category.id.asc())
    return list(db.scalars(stmt).all())


def get_category(db: Session, user_id: int, category_id: int) -> Category:
    return _get_owned_category(db, user_id, category_id)


def create_category(
    db: Session, *, user_id: int, name: str, category_type: CategoryType
) -> Category:
    cleaned_name = normalize_category_name(name)
    type_value = category_type.value

    if _duplicate_exists(
        db, user_id=user_id, name=cleaned_name, category_type=type_value
    ):
        raise DuplicateCategoryError(DUPLICATE_MESSAGE)

    category = Category(
        user_id=user_id,
        name=cleaned_name,
        type=type_value,
        is_default=False,
    )
    db.add(category)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise DuplicateCategoryError(DUPLICATE_MESSAGE) from exc

    db.refresh(category)
    return category


def _budget_count(db: Session, category_id: int) -> int:
    return (
        db.scalar(
            select(func.count()).select_from(Budget).where(Budget.category_id == category_id)
        )
        or 0
    )


def update_category(
    db: Session,
    *,
    user_id: int,
    category_id: int,
    name: str | None = None,
    category_type: CategoryType | None = None,
) -> Category:
    category = _get_owned_category(db, user_id, category_id)

    if category.is_default:
        raise DefaultCategoryProtectedError(DEFAULT_UPDATE_MESSAGE)

    new_name = normalize_category_name(name) if name is not None else category.name
    new_type = category_type.value if category_type is not None else category.type

    if new_type != category.type and _transaction_count(db, category.id) > 0:
        raise CategoryInUseError(CATEGORY_TYPE_LOCKED_MESSAGE)
    if new_type != category.type and _budget_count(db, category.id) > 0:
        raise CategoryInUseError(CATEGORY_TYPE_BUDGET_LOCKED_MESSAGE)

    if _duplicate_exists(
        db,
        user_id=user_id,
        name=new_name,
        category_type=new_type,
        exclude_id=category.id,
    ):
        raise DuplicateCategoryError(DUPLICATE_MESSAGE)

    category.name = new_name
    category.type = new_type
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise DuplicateCategoryError(DUPLICATE_MESSAGE) from exc

    db.refresh(category)
    return category


def delete_category(db: Session, *, user_id: int, category_id: int) -> None:
    category = _get_owned_category(db, user_id, category_id)

    if category.is_default:
        raise DefaultCategoryProtectedError(DEFAULT_DELETE_MESSAGE)

    if _transaction_count(db, category.id) > 0:
        raise CategoryInUseError(CATEGORY_IN_USE_MESSAGE)
    if _budget_count(db, category.id) > 0:
        raise CategoryInUseError(CATEGORY_BUDGET_IN_USE_MESSAGE)

    db.delete(category)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise CategoryInUseError(CATEGORY_IN_USE_MESSAGE) from exc
