from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models.user import User
from app.schemas.report import (
    CategoryReportResponse,
    IncomeVsExpenseResponse,
    MonthlySummaryResponse,
    ReportSummaryResponse,
)
from app.services import csv_export, report_service, transaction_service

router = APIRouter(prefix="/reports", tags=["reports"])

GroupBy = Literal["month", "day"]

CSV_MIMETYPE = "text/csv; charset=utf-8"

SUMMARY_CSV_HEADER = [
    "Currency",
    "Income",
    "Expenses",
    "Net",
]
INCOME_VS_EXPENSE_CSV_HEADER = [
    "Period",
    "Currency",
    "Income",
    "Expenses",
]
CATEGORY_CSV_HEADER = [
    "Category",
    "Currency",
    "Total",
    "Percentage",
]
MONTHLY_CSV_HEADER = [
    "Period",
    "Currency",
    "Income",
    "Expenses",
    "Net",
]

CSV_FILENAMES = {
    "summary": "vaultora_summary.csv",
    "income-vs-expense": "vaultora_income_vs_expense.csv",
    "category-breakdown": "vaultora_category_breakdown.csv",
    "monthly": "vaultora_monthly_summary.csv",
}


def _csv_response(
    filename: str,
    header: list[str],
    rows: list[list[object]],
) -> Response:
    body = csv_export.csv_text(csv_export.build_csv(header, rows))
    return Response(
        content=body,
        media_type=CSV_MIMETYPE,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
            **_with_csv_csp(),
        },
    )


REPORT_ERRORS = (
    report_service.ReportInvalidDateRangeError,
    report_service.ReportDateRangeTooLargeError,
    transaction_service.InvalidDateRangeError,
    ValueError,
)


def _handle_error(exc: Exception) -> HTTPException:
    if isinstance(
        exc,
        (
            report_service.ReportInvalidDateRangeError,
            report_service.ReportDateRangeTooLargeError,
            transaction_service.InvalidDateRangeError,
        ),
    ):
        return HTTPException(status_code=422, detail=str(exc))
    if isinstance(exc, ValueError):
        return HTTPException(status_code=422, detail=str(exc))
    raise exc


def _parse_currency(value: str | None) -> str | None:
    """Validate an optional currency filter, raising ValueError if unsupported."""
    if value is None:
        return None
    normalized = value.strip().upper()
    if not normalized:
        return None
    from app.schemas.transaction import APPROVED_CURRENCIES

    if normalized not in APPROVED_CURRENCIES:
        raise ValueError(f"Unsupported currency code: {normalized}")
    return normalized


def _with_csv_csp() -> dict[str, str]:
    # Keep the generated file inert when served as a document.
    return {"X-Content-Type-Options": "nosniff"}


@router.get("/summary", response_model=ReportSummaryResponse)
def get_summary(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    start_date: date | None = None,
    end_date: date | None = None,
    currency: Annotated[str | None, Query(max_length=10)] = None,
) -> ReportSummaryResponse:
    try:
        return report_service.get_summary(
            db,
            user_id=current_user.id,
            start_date=start_date,
            end_date=end_date,
            currency=_parse_currency(currency),
        )
    except REPORT_ERRORS as exc:
        raise _handle_error(exc) from exc


@router.get("/summary/export.csv")
def export_summary(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    start_date: date | None = None,
    end_date: date | None = None,
    currency: Annotated[str | None, Query(max_length=10)] = None,
) -> Response:
    try:
        result = report_service.get_summary(
            db,
            user_id=current_user.id,
            start_date=start_date,
            end_date=end_date,
            currency=_parse_currency(currency),
        )
    except REPORT_ERRORS as exc:
        raise _handle_error(exc) from exc

    rows = [
        [
            item.currency,
            csv_export.money(item.income),
            csv_export.money(item.expenses),
            csv_export.money(item.net),
        ]
        for item in result.totals
    ]
    if not rows:
        rows = [["No data", "", "", ""]]
    return _csv_response(CSV_FILENAMES["summary"], SUMMARY_CSV_HEADER, rows)


@router.get("/income-vs-expense", response_model=IncomeVsExpenseResponse)
def get_income_vs_expense(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    start_date: date | None = None,
    end_date: date | None = None,
    currency: Annotated[str | None, Query(max_length=10)] = None,
    group_by: Annotated[GroupBy, Query(alias="group_by")] = "month",
) -> IncomeVsExpenseResponse:
    try:
        return report_service.get_income_vs_expense(
            db,
            user_id=current_user.id,
            start_date=start_date,
            end_date=end_date,
            currency=_parse_currency(currency),
            group_by=group_by,
        )
    except REPORT_ERRORS as exc:
        raise _handle_error(exc) from exc


@router.get("/income-vs-expense/export.csv")
def export_income_vs_expense(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    start_date: date | None = None,
    end_date: date | None = None,
    currency: Annotated[str | None, Query(max_length=10)] = None,
    group_by: Annotated[GroupBy, Query(alias="group_by")] = "month",
) -> Response:
    try:
        result = report_service.get_income_vs_expense(
            db,
            user_id=current_user.id,
            start_date=start_date,
            end_date=end_date,
            currency=_parse_currency(currency),
            group_by=group_by,
        )
    except REPORT_ERRORS as exc:
        raise _handle_error(exc) from exc

    rows = [
        [item.period, item.currency, csv_export.money(item.income), csv_export.money(item.expenses)]
        for item in result.items
    ]
    if not rows:
        rows = [["No data", "", "", ""]]
    return _csv_response(
        CSV_FILENAMES["income-vs-expense"], INCOME_VS_EXPENSE_CSV_HEADER, rows
    )


@router.get("/category-breakdown", response_model=CategoryReportResponse)
def get_category_breakdown(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    start_date: date | None = None,
    end_date: date | None = None,
    currency: Annotated[str | None, Query(max_length=10)] = None,
) -> CategoryReportResponse:
    try:
        return report_service.get_category_breakdown(
            db,
            user_id=current_user.id,
            start_date=start_date,
            end_date=end_date,
            currency=_parse_currency(currency),
        )
    except REPORT_ERRORS as exc:
        raise _handle_error(exc) from exc


@router.get("/category-breakdown/export.csv")
def export_category_breakdown(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    start_date: date | None = None,
    end_date: date | None = None,
    currency: Annotated[str | None, Query(max_length=10)] = None,
) -> Response:
    try:
        result = report_service.get_category_breakdown(
            db,
            user_id=current_user.id,
            start_date=start_date,
            end_date=end_date,
            currency=_parse_currency(currency),
        )
    except REPORT_ERRORS as exc:
        raise _handle_error(exc) from exc

    rows = [
        [
            item.category_name,
            item.currency,
            csv_export.money(item.total),
            f"{item.percentage}",
        ]
        for item in result.items
    ]
    if not rows:
        rows = [["No data", "", "", ""]]
    return _csv_response(
        CSV_FILENAMES["category-breakdown"], CATEGORY_CSV_HEADER, rows
    )


@router.get("/monthly", response_model=MonthlySummaryResponse)
def get_monthly_summary(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    start_date: date | None = None,
    end_date: date | None = None,
    currency: Annotated[str | None, Query(max_length=10)] = None,
) -> MonthlySummaryResponse:
    try:
        return report_service.get_monthly_summary(
            db,
            user_id=current_user.id,
            start_date=start_date,
            end_date=end_date,
            currency=_parse_currency(currency),
        )
    except REPORT_ERRORS as exc:
        raise _handle_error(exc) from exc


@router.get("/monthly/export.csv")
def export_monthly(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    start_date: date | None = None,
    end_date: date | None = None,
    currency: Annotated[str | None, Query(max_length=10)] = None,
) -> Response:
    try:
        result = report_service.get_monthly_summary(
            db,
            user_id=current_user.id,
            start_date=start_date,
            end_date=end_date,
            currency=_parse_currency(currency),
        )
    except REPORT_ERRORS as exc:
        raise _handle_error(exc) from exc

    rows = [
        [
            item.period,
            item.currency,
            csv_export.money(item.income),
            csv_export.money(item.expenses),
            csv_export.money(item.net),
        ]
        for item in result.items
    ]
    if not rows:
        rows = [["No data", "", "", "", ""]]
    return _csv_response(CSV_FILENAMES["monthly"], MONTHLY_CSV_HEADER, rows)