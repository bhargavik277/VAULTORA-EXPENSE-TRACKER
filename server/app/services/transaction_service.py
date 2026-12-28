from datetime import date
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.category import Category
from app.models.transaction import Transaction, TransactionType
from app.schemas.transaction import CurrencySummary, TransactionUpdate

NOT_FOUND_MESSAGE = "Transaction not found"
CATEGORY_NOT_FOUND_MESSAGE = "Category not found"
CATEGORY_TYPE_MISMATCH_MESSAGE = "Category type does not match the transaction type"
INVALID_DATE_RANGE_MESSAGE = "start_date must be on or before end_date"

_ZERO = Decimal("0.00")


class TransactionNotFoundError(Exception):
    """Raised when a transaction does not exist for the current user."""


class TransactionCategoryNotFoundError(Exception):
    """Raised when the referenced category does not exist for the current user."""


class CategoryTypeMismatchError(Exception):
    """Raised when a category type does not match the transaction type."""


class InvalidDateRangeError(Exception):
    """Raised when start_date is after end_date."""


def _validate_date_range(start_date: date | None, end_date: date | None) -> None:
    if start_date is not None and end_date is not None and start_date > end_date:
        raise InvalidDateRangeError(INVALID_DATE_RANGE_MESSAGE)


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _get_owned_transaction(
    db: Session, user_id: int, transaction_id: int
) -> Transaction:
    transaction = db.scalar(
        select(Transaction).where(
            Transaction.id == transaction_id, Transaction.user_id == user_id
        )
    )
    if transaction is None:
        raise TransactionNotFoundError(NOT_FOUND_MESSAGE)
    return transaction


def _get_validated_category(
    db: Session, *, user_id: int, category_id: int, transaction_type: str
) -> Category:
    category = db.scalar(
        select(Category).where(Category.id == category_id, Category.user_id == user_id)
    )
    if category is None:
        raise TransactionCategoryNotFoundError(CATEGORY_NOT_FOUND_MESSAGE)
    if category.type != transaction_type:
        raise CategoryTypeMismatchError(CATEGORY_TYPE_MISMATCH_MESSAGE)
    return category


def list_transactions(
    db: Session,
    *,
    user_id: int,
    limit: int = 20,
    offset: int = 0,
    transaction_type: TransactionType | None = None,
    category_id: int | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
    search: str | None = None,
) -> tuple[list[Transaction], int]:
    _validate_date_range(start_date, end_date)

    filters = [Transaction.user_id == user_id]
    if transaction_type is not None:
        filters.append(Transaction.type == transaction_type.value)
    if category_id is not None:
        filters.append(Transaction.category_id == category_id)
    if start_date is not None:
        filters.append(Transaction.transaction_date >= start_date)
    if end_date is not None:
        filters.append(Transaction.transaction_date <= end_date)

    if search is not None:
        cleaned_search = search.strip()
        if cleaned_search:
            pattern = f"%{_escape_like(cleaned_search)}%"
            filters.append(Transaction.description.ilike(pattern, escape="\\"))

    total = db.scalar(
        select(func.count()).select_from(Transaction).where(*filters)
    ) or 0

    stmt = (
        select(Transaction)
        .where(*filters)
        .order_by(Transaction.transaction_date.desc(), Transaction.id.desc())
        .limit(limit)
        .offset(offset)
    )
    items = list(db.scalars(stmt).all())
    return items, int(total)


def get_transaction(db: Session, *, user_id: int, transaction_id: int) -> Transaction:
    return _get_owned_transaction(db, user_id, transaction_id)


def create_transaction(
    db: Session,
    *,
    user_id: int,
    category_id: int,
    transaction_type: TransactionType,
    amount: Decimal,
    currency: str,
    description: str | None,
    transaction_date: date,
) -> Transaction:
    _get_validated_category(
        db,
        user_id=user_id,
        category_id=category_id,
        transaction_type=transaction_type.value,
    )

    transaction = Transaction(
        user_id=user_id,
        category_id=category_id,
        type=transaction_type.value,
        amount=amount,
        currency=currency,
        description=description,
        transaction_date=transaction_date,
    )
    db.add(transaction)
    db.commit()
    db.refresh(transaction)
    return transaction


def update_transaction(
    db: Session,
    *,
    user_id: int,
    transaction_id: int,
    payload: TransactionUpdate,
) -> Transaction:
    transaction = _get_owned_transaction(db, user_id, transaction_id)

    next_category_id = (
        payload.category_id
        if payload.category_id is not None
        else transaction.category_id
    )
    next_type = (
        payload.type.value if payload.type is not None else transaction.type
    )

    _get_validated_category(
        db,
        user_id=user_id,
        category_id=next_category_id,
        transaction_type=next_type,
    )

    transaction.category_id = next_category_id
    transaction.type = next_type
    if payload.amount is not None:
        transaction.amount = payload.amount
    if payload.currency is not None:
        transaction.currency = payload.currency
    if "description" in payload.model_fields_set:
        transaction.description = payload.description
    if payload.transaction_date is not None:
        transaction.transaction_date = payload.transaction_date

    db.commit()
    db.refresh(transaction)
    return transaction


def delete_transaction(db: Session, *, user_id: int, transaction_id: int) -> None:
    transaction = _get_owned_transaction(db, user_id, transaction_id)
    db.delete(transaction)
    db.commit()


def get_transaction_summary(
    db: Session,
    *,
    user_id: int,
    start_date: date | None = None,
    end_date: date | None = None,
) -> list[CurrencySummary]:
    _validate_date_range(start_date, end_date)

    filters = [Transaction.user_id == user_id]
    if start_date is not None:
        filters.append(Transaction.transaction_date >= start_date)
    if end_date is not None:
        filters.append(Transaction.transaction_date <= end_date)

    rows = db.execute(
        select(
            Transaction.currency,
            Transaction.type,
            func.coalesce(func.sum(Transaction.amount), 0),
        )
        .where(*filters)
        .group_by(Transaction.currency, Transaction.type)
    ).all()

    by_currency: dict[str, dict[str, Decimal]] = {}
    for currency, tx_type, total_amount in rows:
        bucket = by_currency.setdefault(
            currency,
            {
                TransactionType.INCOME.value: _ZERO,
                TransactionType.EXPENSE.value: _ZERO,
            },
        )
        amount_dec = (
            total_amount
            if isinstance(total_amount, Decimal)
            else Decimal(str(total_amount))
        )
        bucket[tx_type] = amount_dec.quantize(_ZERO)

    summaries: list[CurrencySummary] = []
    for currency in sorted(by_currency):
        income = by_currency[currency][TransactionType.INCOME.value]
        expenses = by_currency[currency][TransactionType.EXPENSE.value]
        summaries.append(
            CurrencySummary(
                currency=currency,
                income=income,
                expenses=expenses,
                net=income - expenses,
            )
        )
    return summaries
