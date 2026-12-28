import calendar
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.category import Category
from app.models.transaction import Transaction, TransactionType
from app.schemas.report import (
    CategoryReportItem,
    CategoryReportResponse,
    IncomeVsExpensePoint,
    IncomeVsExpenseResponse,
    MonthlyPoint,
    MonthlySummaryResponse,
    ReportCurrencyTotal,
    ReportPeriod,
    ReportSummaryResponse,
)
from app.services import transaction_service

_ZERO = Decimal("0.00")
_HUNDRED = Decimal("100")
MAX_REPORT_DAYS = 3660

GroupBy = Literal["month", "day"]


class ReportInvalidDateRangeError(Exception):
    """Raised when the report date range is invalid."""


class ReportDateRangeTooLargeError(Exception):
    """Raised when the report date range exceeds MAX_REPORT_DAYS."""


def _resolve_period(start_date: date | None, end_date: date | None) -> ReportPeriod:
    """Return a validated period, defaulting to the current month."""
    if start_date is None and end_date is None:
        today = date.today()
        start_date = today.replace(day=1)
        end_date = today.replace(day=calendar.monthrange(today.year, today.month)[1])

    if start_date is None:
        start_date = end_date
    if end_date is None:
        end_date = start_date

    transaction_service._validate_date_range(start_date, end_date)
    if (end_date - start_date).days > MAX_REPORT_DAYS:
        raise ReportDateRangeTooLargeError(
            f"Date range is too large. Maximum is {MAX_REPORT_DAYS} days."
        )
    return ReportPeriod(start_date=start_date, end_date=end_date)


def _money(value: object) -> Decimal:
    """Convert a SQL aggregate to a quantized Decimal, never a float."""
    if isinstance(value, Decimal):
        return value
    return Decimal(str(value))


def _validate_currency(currency: str | None) -> str | None:
    if currency is None:
        return None
    normalized = currency.strip().upper()
    if not normalized:
        return None
    from app.schemas.transaction import APPROVED_CURRENCIES

    if normalized not in APPROVED_CURRENCIES:
        raise ValueError(f"Unsupported currency code: {normalized}")
    return normalized


def _base_filters(
    user_id: int, start: date, end: date, currency: str | None
) -> list[object]:
    filters: list[object] = [
        Transaction.user_id == user_id,
        Transaction.transaction_date >= start,
        Transaction.transaction_date <= end,
    ]
    if currency is not None:
        filters.append(Transaction.currency == currency)
    return filters


def _totals_for(
    db: Session, user_id: int, start: date, end: date, currency: str | None
) -> list[ReportCurrencyTotal]:
    rows = db.execute(
        select(
            Transaction.currency,
            Transaction.type,
            func.coalesce(func.sum(Transaction.amount), 0),
        )
        .where(*_base_filters(user_id, start, end, currency))
        .group_by(Transaction.currency, Transaction.type)
    ).all()

    by_currency: dict[str, dict[str, Decimal]] = {}
    for row_currency, tx_type, amount in rows:
        bucket = by_currency.setdefault(
            str(row_currency),
            {TransactionType.INCOME.value: _ZERO, TransactionType.EXPENSE.value: _ZERO},
        )
        bucket[str(tx_type)] = _money(amount).quantize(_ZERO)

    totals: list[ReportCurrencyTotal] = []
    for code in sorted(by_currency):
        bucket = by_currency[code]
        income = bucket[TransactionType.INCOME.value]
        expenses = bucket[TransactionType.EXPENSE.value]
        totals.append(
            ReportCurrencyTotal(
                currency=code,
                income=income,
                expenses=expenses,
                net=income - expenses,
            )
        )
    return totals


def get_summary(
    db: Session,
    *,
    user_id: int,
    start_date: date | None = None,
    end_date: date | None = None,
    currency: str | None = None,
) -> ReportSummaryResponse:
    resolved = _resolve_period(start_date, end_date)
    selected = _validate_currency(currency)
    totals = _totals_for(
        db, user_id=user_id, start=resolved.start_date, end=resolved.end_date, currency=selected
    )
    return ReportSummaryResponse(period=resolved, totals=totals)


def _period_labels(start: date, end: date, group_by: GroupBy) -> list[tuple[str, str]]:
    """Return (key, label) buckets in chronological order."""
    buckets: list[tuple[str, str]] = []
    if group_by == "day":
        current = start
        while current <= end:
            buckets.append((current.isoformat(), current.isoformat()))
            current += timedelta(days=1)
        return buckets

    current = start.replace(day=1)
    last = end.replace(day=1)
    while current <= last:
        buckets.append(
            (f"{current.year:04d}-{current.month:02d}", f"{current.year:04d}-{current.month:02d}")
        )
        if current.month == 12:
            current = current.replace(year=current.year + 1, month=1)
        else:
            current = current.replace(month=current.month + 1)
    return buckets


def _bucket_date(value: date, group_by: GroupBy) -> str:
    if group_by == "day":
        return value.isoformat()
    return f"{value.year:04d}-{value.month:02d}"


def _time_series(
    db: Session,
    *,
    user_id: int,
    start: date,
    end: date,
    group_by: GroupBy,
    currency: str | None,
) -> dict[str, dict[str, dict[str, Decimal]]]:
    rows = db.execute(
        select(
            Transaction.transaction_date,
            Transaction.currency,
            Transaction.type,
            func.coalesce(func.sum(Transaction.amount), 0),
        )
        .where(*_base_filters(user_id, start, end, currency))
        .group_by(Transaction.transaction_date, Transaction.currency, Transaction.type)
    ).all()

    buckets = _period_labels(start, end, group_by)
    agg: dict[str, dict[str, dict[str, Decimal]]] = {}
    for tx_date, row_currency, tx_type, amount in rows:
        key = _bucket_date(tx_date, group_by)
        currency_bucket = agg.setdefault(key, {})
        code = str(row_currency)
        per_currency = currency_bucket.setdefault(
            code,
            {TransactionType.INCOME.value: _ZERO, TransactionType.EXPENSE.value: _ZERO},
        )
        per_currency[str(tx_type)] = (
            per_currency[str(tx_type)] + _money(amount).quantize(_ZERO)
        )
    return {key: agg[key] for key, _ in buckets if key in agg}


def _income_vs_expense(
    db: Session,
    *,
    user_id: int,
    start: date,
    end: date,
    group_by: GroupBy,
    currency: str | None,
) -> IncomeVsExpenseResponse:
    resolved = ReportPeriod(start_date=start, end_date=end)
    totals = _totals_for(db, user_id, start, end, currency)
    data = _time_series(
        db, user_id=user_id, start=start, end=end, group_by=group_by, currency=currency
    )

    available_currencies = sorted(
        _currency_codes(db, user_id, start, end, currency)
    )
    items: list[IncomeVsExpensePoint] = []
    for key, _label in _period_labels(start, end, group_by):
        bucket = data.get(key, {})
        for code in available_currencies:
            per_currency = bucket.get(code)
            income = _ZERO if per_currency is None else per_currency[TransactionType.INCOME.value]
            expenses = (
                _ZERO
                if per_currency is None
                else per_currency[TransactionType.EXPENSE.value]
            )
            items.append(
                IncomeVsExpensePoint(
                    period=key,
                    currency=code,
                    income=income,
                    expenses=expenses,
                )
            )

    return IncomeVsExpenseResponse(
        period=resolved, group_by=group_by, totals=totals, items=items
    )


def _currency_codes(
    db: Session, user_id: int, start: date, end: date, currency: str | None
) -> list[str]:
    rows = db.execute(
        select(Transaction.currency)
        .where(*_base_filters(user_id, start, end, currency))
        .distinct()
    ).all()
    return sorted(str(row[0]) for row in rows)


def get_income_vs_expense(
    db: Session,
    *,
    user_id: int,
    start_date: date | None = None,
    end_date: date | None = None,
    currency: str | None = None,
    group_by: GroupBy = "month",
) -> IncomeVsExpenseResponse:
    resolved = _resolve_period(start_date, end_date)
    selected = _validate_currency(currency)
    # A single-day range is still emitted as explicit day buckets.
    return _income_vs_expense(
        db,
        user_id=user_id,
        start=resolved.start_date,
        end=resolved.end_date,
        group_by=group_by,
        currency=selected,
    )


def _category_rows(
    db: Session, user_id: int, start: date, end: date, currency: str | None
) -> list[tuple[int, str, str, Decimal]]:
    rows = db.execute(
        select(
            Transaction.category_id,
            Category.name,
            Transaction.currency,
            func.coalesce(func.sum(Transaction.amount), 0),
        )
        .join(Category, Transaction.category_id == Category.id)
        .where(
            *_base_filters(user_id, start, end, currency),
            Transaction.type == TransactionType.EXPENSE.value,
        )
        .group_by(Transaction.category_id, Category.name, Transaction.currency)
    ).all()
    return [
        (int(category_id), str(name), str(c), _money(amount).quantize(_ZERO))
        for category_id, name, c, amount in rows
    ]


def get_category_breakdown(
    db: Session,
    *,
    user_id: int,
    start_date: date | None = None,
    end_date: date | None = None,
    currency: str | None = None,
) -> CategoryReportResponse:
    resolved = _resolve_period(start_date, end_date)
    selected = _validate_currency(currency)
    rows = _category_rows(
        db, user_id=user_id, start=resolved.start_date, end=resolved.end_date, currency=selected
    )

    totals_by_currency: dict[str, Decimal] = {}
    for _category_id, _name, code, total in rows:
        totals_by_currency[code] = totals_by_currency.get(code, _ZERO) + total

    items: list[CategoryReportItem] = []
    for category_id, name, code, total in sorted(
        rows, key=lambda row: (row[2], -row[3], row[1])
    ):
        currency_total = totals_by_currency.get(code, _ZERO)
        if currency_total > _ZERO:
            percentage = (total / currency_total * _HUNDRED).quantize(
                _ZERO, rounding=ROUND_HALF_UP
            )
        else:
            percentage = _ZERO
        items.append(
            CategoryReportItem(
                category_id=category_id,
                category_name=name,
                currency=code,
                total=total,
                percentage=percentage,
            )
        )
    return CategoryReportResponse(period=resolved, items=items)


def get_monthly_summary(
    db: Session,
    *,
    user_id: int,
    start_date: date | None = None,
    end_date: date | None = None,
    currency: str | None = None,
) -> MonthlySummaryResponse:
    resolved = _resolve_period(start_date, end_date)
    selected = _validate_currency(currency)
    data = _time_series(
        db,
        user_id=user_id,
        start=resolved.start_date,
        end=resolved.end_date,
        group_by="month",
        currency=selected,
    )
    available_currencies = _currency_codes(
        db, user_id, resolved.start_date, resolved.end_date, selected
    )

    items: list[MonthlyPoint] = []
    for key, _label in _period_labels(resolved.start_date, resolved.end_date, "month"):
        bucket = data.get(key, {})
        for code in available_currencies:
            per_currency = bucket.get(code)
            income = _ZERO if per_currency is None else per_currency[TransactionType.INCOME.value]
            expenses = (
                _ZERO
                if per_currency is None
                else per_currency[TransactionType.EXPENSE.value]
            )
            items.append(
                MonthlyPoint(
                    period=key,
                    currency=code,
                    income=income,
                    expenses=expenses,
                    net=income - expenses,
                )
            )
    return MonthlySummaryResponse(period=resolved, items=items)