from calendar import monthrange
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.category import Category
from app.models.transaction import Transaction, TransactionType
from app.schemas.dashboard import (
    DashboardCategoryBreakdownItem,
    DashboardCategoryBreakdownResponse,
    DashboardCurrencyTotal,
    DashboardOverviewResponse,
    DashboardPeriod,
    DashboardTrendPoint,
    DashboardTrendsResponse,
)
from app.services import budget_service, transaction_service

_ZERO = Decimal("0.00")
_HUNDRED = Decimal("100")

GroupBy = Literal["day", "week", "month"]


def _current_month_period() -> tuple[date, date]:
    today = date.today()
    start = today.replace(day=1)
    end = today.replace(day=monthrange(today.year, today.month)[1])
    return start, end


def _resolve_period(
    start_date: date | None, end_date: date | None
) -> tuple[date, date]:
    if start_date is None and end_date is None:
        return _current_month_period()
    if start_date is None:
        start_date = end_date
    if end_date is None:
        end_date = start_date
    transaction_service._validate_date_range(start_date, end_date)
    return start_date, end_date


def get_overview(
    db: Session,
    *,
    user_id: int,
    start_date: date | None = None,
    end_date: date | None = None,
) -> DashboardOverviewResponse:
    resolved_start, resolved_end = _resolve_period(start_date, end_date)
    summaries = transaction_service.get_transaction_summary(
        db, user_id=user_id, start_date=resolved_start, end_date=resolved_end
    )
    totals = [
        DashboardCurrencyTotal(
            currency=s.currency,
            income=s.income,
            expenses=s.expenses,
            net=s.net,
        )
        for s in summaries
    ]
    return DashboardOverviewResponse(
        period=DashboardPeriod(start_date=resolved_start, end_date=resolved_end),
        totals=totals,
    )


def _bucket_label(tx_date: date, group_by: GroupBy) -> str:
    if group_by == "day":
        return tx_date.isoformat()
    if group_by == "week":
        week_start = tx_date - timedelta(days=tx_date.weekday())
        return week_start.isoformat()
    # month
    return f"{tx_date.year:04d}-{tx_date.month:02d}"


def _iter_buckets(start: date, end: date, group_by: GroupBy) -> list[tuple[str, str]]:
    """Return list of (key, label) in chronological order."""
    result: list[tuple[str, str]] = []
    if group_by == "day":
        current = start
        while current <= end:
            label = current.isoformat()
            result.append((label, label))
            current += timedelta(days=1)
    elif group_by == "week":
        current = start - timedelta(days=start.weekday())
        while current <= end:
            label = current.isoformat()
            result.append((label, label))
            current += timedelta(days=7)
    else:  # month
        y, m = start.year, start.month
        while (y, m) <= (end.year, end.month):
            label = f"{y:04d}-{m:02d}"
            result.append((label, label))
            if m == 12:
                y += 1
                m = 1
            else:
                m += 1
    return result


def get_trends(
    db: Session,
    *,
    user_id: int,
    start_date: date | None = None,
    end_date: date | None = None,
    group_by: GroupBy = "month",
) -> DashboardTrendsResponse:
    resolved_start, resolved_end = _resolve_period(start_date, end_date)
    # fetch aggregated rows
    rows = db.execute(
        select(
            Transaction.transaction_date,
            Transaction.currency,
            Transaction.type,
            func.coalesce(func.sum(Transaction.amount), 0),
        )
        .where(
            Transaction.user_id == user_id,
            Transaction.transaction_date >= resolved_start,
            Transaction.transaction_date <= resolved_end,
        )
        .group_by(
            Transaction.transaction_date,
            Transaction.currency,
            Transaction.type,
        )
    ).all()

    # aggregate into bucket -> currency -> [income, expenses]
    agg: dict[str, dict[str, list[Decimal]]] = {}
    currencies: set[str] = set()
    for tx_date, currency, tx_type, total_amount in rows:
        currencies.add(str(currency))
        amount_dec = (
            total_amount
            if isinstance(total_amount, Decimal)
            else Decimal(str(total_amount))
        ).quantize(_ZERO)
        label = _bucket_label(tx_date, group_by)
        bucket = agg.setdefault(label, {})
        cur_bucket = bucket.setdefault(str(currency), [_ZERO, _ZERO])
        if tx_type == TransactionType.INCOME.value:
            cur_bucket[0] += amount_dec
        else:
            cur_bucket[1] += amount_dec

    sorted_currencies = sorted(currencies)
    items: list[DashboardTrendPoint] = []
    for _bucket_start, label in _iter_buckets(resolved_start, resolved_end, group_by):
        currency_map = agg.get(label, {})
        if not sorted_currencies:
            # No data at all; emit nothing for this bucket.
            continue
        for currency in sorted_currencies:
            inc, exp = currency_map.get(currency, [_ZERO, _ZERO])
            items.append(
                DashboardTrendPoint(
                    period=label,
                    currency=currency,
                    income=inc.quantize(_ZERO),
                    expenses=exp.quantize(_ZERO),
                )
            )

    return DashboardTrendsResponse(
        period=DashboardPeriod(start_date=resolved_start, end_date=resolved_end),
        group_by=group_by,
        items=items,
    )


def get_category_breakdown(
    db: Session,
    *,
    user_id: int,
    start_date: date | None = None,
    end_date: date | None = None,
) -> DashboardCategoryBreakdownResponse:
    resolved_start, resolved_end = _resolve_period(start_date, end_date)

    rows = db.execute(
        select(
            Transaction.category_id,
            Category.name,
            Transaction.currency,
            func.coalesce(func.sum(Transaction.amount), 0),
        )
        .join(Category, Transaction.category_id == Category.id)
        .where(
            Transaction.user_id == user_id,
            Transaction.type == TransactionType.EXPENSE.value,
            Transaction.transaction_date >= resolved_start,
            Transaction.transaction_date <= resolved_end,
        )
        .group_by(
            Transaction.category_id,
            Category.name,
            Transaction.currency,
        )
    ).all()

    totals_by_currency: dict[str, Decimal] = {}
    for _cat_id, _name, currency, total_amount in rows:
        amount_dec = (
            total_amount
            if isinstance(total_amount, Decimal)
            else Decimal(str(total_amount))
        )
        totals_by_currency[str(currency)] = totals_by_currency.get(
            str(currency), _ZERO
        ) + amount_dec

    items: list[DashboardCategoryBreakdownItem] = []
    for cat_id, name, currency, total_amount in rows:
        currency_str = str(currency)
        amount_dec = (
            total_amount
            if isinstance(total_amount, Decimal)
            else Decimal(str(total_amount))
        ).quantize(_ZERO)
        currency_total = totals_by_currency.get(currency_str, _ZERO)
        if currency_total > _ZERO:
            pct = (amount_dec / currency_total * _HUNDRED).quantize(
                _ZERO, rounding=ROUND_HALF_UP
            )
        else:
            pct = _ZERO
        items.append(
            DashboardCategoryBreakdownItem(
                category_id=int(cat_id),
                category_name=str(name),
                currency=currency_str,
                total=amount_dec,
                percentage=pct,
            )
        )

    items.sort(key=lambda x: (x.currency, -x.total))
    return DashboardCategoryBreakdownResponse(
        period=DashboardPeriod(start_date=resolved_start, end_date=resolved_end),
        items=items,
    )


def get_recent_transactions(
    db: Session,
    *,
    user_id: int,
    start_date: date | None = None,
    end_date: date | None = None,
    limit: int = 10,
) -> list:
    items, _ = transaction_service.list_transactions(
        db,
        user_id=user_id,
        limit=limit,
        offset=0,
        start_date=start_date,
        end_date=end_date,
    )
    return items


def get_budget_overview(
    db: Session,
    *,
    user_id: int,
    month: int | None = None,
    year: int | None = None,
):
    today = date.today()
    resolved_month = month if month is not None else today.month
    resolved_year = year if year is not None else today.year
    items, summaries = budget_service.list_budgets(
        db, user_id=user_id, month=resolved_month, year=resolved_year
    )
    near = sum(1 for b in items if b.status == "NEAR_LIMIT")
    over = sum(1 for b in items if b.status == "OVER_BUDGET")
    return resolved_month, resolved_year, items, summaries, near, over
