from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import Integer, extract, func, select, tuple_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.budget import Budget
from app.models.category import Category, CategoryType
from app.models.transaction import Transaction, TransactionType
from app.schemas.budget import (
    BudgetCurrencySummary,
    BudgetResponse,
    BudgetStatus,
    BudgetUpdate,
)

NOT_FOUND_MESSAGE = "Budget not found"
CATEGORY_NOT_FOUND_MESSAGE = "Category not found"
INVALID_CATEGORY_TYPE_MESSAGE = "Budgets can only be created for EXPENSE categories"
DUPLICATE_BUDGET_MESSAGE = (
    "A budget already exists for this category, currency, and month"
)

_ZERO = Decimal("0.00")
_HUNDRED = Decimal("100")
_NEAR_LIMIT_THRESHOLD = Decimal("80.00")


class BudgetNotFoundError(Exception):
    """Raised when a budget does not exist for the current user."""


class BudgetCategoryNotFoundError(Exception):
    """Raised when the referenced category does not exist for the current user."""


class InvalidBudgetCategoryError(Exception):
    """Raised when a budget references a non-EXPENSE category."""


class DuplicateBudgetError(Exception):
    """Raised when a budget already exists for the same user, category, currency, and period."""


def _get_owned_budget(db: Session, user_id: int, budget_id: int) -> Budget:
    budget = db.scalar(
        select(Budget).where(Budget.id == budget_id, Budget.user_id == user_id)
    )
    if budget is None:
        raise BudgetNotFoundError(NOT_FOUND_MESSAGE)
    return budget


def _get_validated_expense_category(
    db: Session, *, user_id: int, category_id: int
) -> Category:
    category = db.scalar(
        select(Category).where(Category.id == category_id, Category.user_id == user_id)
    )
    if category is None:
        raise BudgetCategoryNotFoundError(CATEGORY_NOT_FOUND_MESSAGE)
    if category.type != CategoryType.EXPENSE.value:
        raise InvalidBudgetCategoryError(INVALID_CATEGORY_TYPE_MESSAGE)
    return category


def _duplicate_exists(
    db: Session,
    *,
    user_id: int,
    category_id: int,
    currency: str,
    month: int,
    year: int,
    exclude_id: int | None = None,
) -> bool:
    stmt = select(Budget.id).where(
        Budget.user_id == user_id,
        Budget.category_id == category_id,
        Budget.currency == currency,
        Budget.month == month,
        Budget.year == year,
    )
    if exclude_id is not None:
        stmt = stmt.where(Budget.id != exclude_id)
    return db.scalar(stmt) is not None


def _compute_percentage(spent: Decimal, limit: Decimal) -> Decimal:
    if limit <= _ZERO:
        return _ZERO
    return ((spent / limit) * _HUNDRED).quantize(_ZERO, rounding=ROUND_HALF_UP)


def _derive_status(spent: Decimal, limit: Decimal, percentage: Decimal) -> BudgetStatus:
    if spent > limit:
        return BudgetStatus.OVER_BUDGET
    if percentage >= _NEAR_LIMIT_THRESHOLD:
        return BudgetStatus.NEAR_LIMIT
    return BudgetStatus.ON_TRACK


def _fetch_spent_by_key(
    db: Session, *, user_id: int, budgets: list[Budget]
) -> dict[tuple[int, str, int, int], Decimal]:
    if not budgets:
        return {}

    keys = list(
        {(b.category_id, b.currency, b.year, b.month) for b in budgets}
    )
    year_col = extract("year", Transaction.transaction_date).cast(Integer)
    month_col = extract("month", Transaction.transaction_date).cast(Integer)

    rows = db.execute(
        select(
            Transaction.category_id,
            Transaction.currency,
            year_col,
            month_col,
            func.coalesce(func.sum(Transaction.amount), 0),
        )
        .where(
            Transaction.user_id == user_id,
            Transaction.type == TransactionType.EXPENSE.value,
            tuple_(
                Transaction.category_id,
                Transaction.currency,
                year_col,
                month_col,
            ).in_(keys),
        )
        .group_by(
            Transaction.category_id,
            Transaction.currency,
            year_col,
            month_col,
        )
    ).all()

    spent_map: dict[tuple[int, str, int, int], Decimal] = {}
    for cat_id, currency, yr, mo, total_amount in rows:
        amount_dec = (
            total_amount
            if isinstance(total_amount, Decimal)
            else Decimal(str(total_amount))
        )
        spent_map[(int(cat_id), str(currency), int(yr), int(mo))] = amount_dec.quantize(
            _ZERO
        )
    return spent_map


def _to_budget_response(
    budget: Budget, spent_map: dict[tuple[int, str, int, int], Decimal]
) -> BudgetResponse:
    key = (budget.category_id, budget.currency, budget.year, budget.month)
    amount_spent = spent_map.get(key, _ZERO)
    amount_limit = (
        budget.amount_limit
        if isinstance(budget.amount_limit, Decimal)
        else Decimal(str(budget.amount_limit))
    ).quantize(_ZERO)
    remaining_amount = (amount_limit - amount_spent).quantize(_ZERO)
    percentage_used = _compute_percentage(amount_spent, amount_limit)
    is_over_budget = amount_spent > amount_limit
    status = _derive_status(amount_spent, amount_limit, percentage_used)

    return BudgetResponse(
        id=budget.id,
        user_id=budget.user_id,
        category_id=budget.category_id,
        category=budget.category,
        amount_limit=amount_limit,
        currency=budget.currency,
        month=budget.month,
        year=budget.year,
        amount_spent=amount_spent,
        remaining_amount=remaining_amount,
        percentage_used=percentage_used,
        is_over_budget=is_over_budget,
        status=status,
        created_at=budget.created_at,
        updated_at=budget.updated_at,
    )


def _build_currency_summaries(
    responses: list[BudgetResponse],
) -> list[BudgetCurrencySummary]:
    by_currency: dict[str, dict[str, object]] = {}
    for item in responses:
        bucket = by_currency.setdefault(
            item.currency,
            {
                "limit": _ZERO,
                "spent": _ZERO,
                "count": 0,
                "over_count": 0,
            },
        )
        bucket["limit"] = bucket["limit"] + item.amount_limit  # type: ignore[operator]
        bucket["spent"] = bucket["spent"] + item.amount_spent  # type: ignore[operator]
        bucket["count"] = int(bucket["count"]) + 1  # type: ignore[arg-type]
        if item.is_over_budget:
            bucket["over_count"] = int(bucket["over_count"]) + 1  # type: ignore[arg-type]

    summaries: list[BudgetCurrencySummary] = []
    for currency in sorted(by_currency):
        bucket = by_currency[currency]
        total_limit: Decimal = bucket["limit"]  # type: ignore[assignment]
        total_spent: Decimal = bucket["spent"]  # type: ignore[assignment]
        summaries.append(
            BudgetCurrencySummary(
                currency=currency,
                total_limit=total_limit.quantize(_ZERO),
                total_spent=total_spent.quantize(_ZERO),
                total_remaining=(total_limit - total_spent).quantize(_ZERO),
                percentage_used=_compute_percentage(total_spent, total_limit),
                budget_count=int(bucket["count"]),  # type: ignore[arg-type]
                over_budget_count=int(bucket["over_count"]),  # type: ignore[arg-type]
            )
        )
    return summaries


def list_budgets(
    db: Session,
    *,
    user_id: int,
    month: int | None = None,
    year: int | None = None,
    currency: str | None = None,
) -> tuple[list[BudgetResponse], list[BudgetCurrencySummary]]:
    filters = [Budget.user_id == user_id]
    if month is not None:
        filters.append(Budget.month == month)
    if year is not None:
        filters.append(Budget.year == year)
    if currency is not None:
        filters.append(Budget.currency == currency)

    budgets = list(
        db.scalars(
            select(Budget)
            .where(*filters)
            .order_by(Budget.year.desc(), Budget.month.desc(), Budget.id.asc())
        ).all()
    )
    spent_map = _fetch_spent_by_key(db, user_id=user_id, budgets=budgets)
    responses = [_to_budget_response(b, spent_map) for b in budgets]
    summaries = _build_currency_summaries(responses)
    return responses, summaries


def get_budget(db: Session, *, user_id: int, budget_id: int) -> BudgetResponse:
    budget = _get_owned_budget(db, user_id, budget_id)
    spent_map = _fetch_spent_by_key(db, user_id=user_id, budgets=[budget])
    return _to_budget_response(budget, spent_map)


def create_budget(
    db: Session,
    *,
    user_id: int,
    category_id: int,
    amount_limit: Decimal,
    currency: str,
    month: int,
    year: int,
) -> BudgetResponse:
    _get_validated_expense_category(db, user_id=user_id, category_id=category_id)

    if _duplicate_exists(
        db,
        user_id=user_id,
        category_id=category_id,
        currency=currency,
        month=month,
        year=year,
    ):
        raise DuplicateBudgetError(DUPLICATE_BUDGET_MESSAGE)

    budget = Budget(
        user_id=user_id,
        category_id=category_id,
        amount_limit=amount_limit,
        currency=currency,
        month=month,
        year=year,
    )
    db.add(budget)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise DuplicateBudgetError(DUPLICATE_BUDGET_MESSAGE) from exc

    db.refresh(budget)
    spent_map = _fetch_spent_by_key(db, user_id=user_id, budgets=[budget])
    return _to_budget_response(budget, spent_map)


def update_budget(
    db: Session,
    *,
    user_id: int,
    budget_id: int,
    payload: BudgetUpdate,
) -> BudgetResponse:
    budget = _get_owned_budget(db, user_id, budget_id)

    next_category_id = (
        payload.category_id if payload.category_id is not None else budget.category_id
    )
    next_currency = (
        payload.currency if payload.currency is not None else budget.currency
    )
    next_month = payload.month if payload.month is not None else budget.month
    next_year = payload.year if payload.year is not None else budget.year

    _get_validated_expense_category(
        db, user_id=user_id, category_id=next_category_id
    )

    if _duplicate_exists(
        db,
        user_id=user_id,
        category_id=next_category_id,
        currency=next_currency,
        month=next_month,
        year=next_year,
        exclude_id=budget.id,
    ):
        raise DuplicateBudgetError(DUPLICATE_BUDGET_MESSAGE)

    budget.category_id = next_category_id
    if payload.amount_limit is not None:
        budget.amount_limit = payload.amount_limit
    budget.currency = next_currency
    budget.month = next_month
    budget.year = next_year

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise DuplicateBudgetError(DUPLICATE_BUDGET_MESSAGE) from exc

    db.refresh(budget)
    spent_map = _fetch_spent_by_key(db, user_id=user_id, budgets=[budget])
    return _to_budget_response(budget, spent_map)


def delete_budget(db: Session, *, user_id: int, budget_id: int) -> None:
    budget = _get_owned_budget(db, user_id, budget_id)
    db.delete(budget)
    db.commit()
