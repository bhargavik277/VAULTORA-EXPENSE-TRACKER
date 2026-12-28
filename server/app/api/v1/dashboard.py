from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models.user import User
from app.schemas.dashboard import (
    DashboardBudgetOverviewResponse,
    DashboardCategoryBreakdownResponse,
    DashboardOverviewResponse,
    DashboardRecentTransactionsResponse,
    DashboardTrendsResponse,
)
from app.schemas.transaction import TransactionResponse
from app.services import dashboard_service, transaction_service

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def _unprocessable(exc: Exception) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
    )


@router.get("/overview", response_model=DashboardOverviewResponse)
def get_overview(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    start_date: date | None = None,
    end_date: date | None = None,
) -> DashboardOverviewResponse:
    try:
        return dashboard_service.get_overview(
            db,
            user_id=current_user.id,
            start_date=start_date,
            end_date=end_date,
        )
    except transaction_service.InvalidDateRangeError as exc:
        raise _unprocessable(exc) from exc


@router.get("/trends", response_model=DashboardTrendsResponse)
def get_trends(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    start_date: date | None = None,
    end_date: date | None = None,
    group_by: Annotated[
        Literal["day", "week", "month"], Query(alias="group_by")
    ] = "month",
) -> DashboardTrendsResponse:
    try:
        return dashboard_service.get_trends(
            db,
            user_id=current_user.id,
            start_date=start_date,
            end_date=end_date,
            group_by=group_by,
        )
    except transaction_service.InvalidDateRangeError as exc:
        raise _unprocessable(exc) from exc


@router.get("/category-breakdown", response_model=DashboardCategoryBreakdownResponse)
def get_category_breakdown(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    start_date: date | None = None,
    end_date: date | None = None,
) -> DashboardCategoryBreakdownResponse:
    try:
        return dashboard_service.get_category_breakdown(
            db,
            user_id=current_user.id,
            start_date=start_date,
            end_date=end_date,
        )
    except transaction_service.InvalidDateRangeError as exc:
        raise _unprocessable(exc) from exc


@router.get("/recent-transactions", response_model=DashboardRecentTransactionsResponse)
def get_recent_transactions(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    start_date: date | None = None,
    end_date: date | None = None,
    limit: Annotated[int, Query(ge=1, le=50)] = 10,
) -> DashboardRecentTransactionsResponse:
    try:
        items = dashboard_service.get_recent_transactions(
            db,
            user_id=current_user.id,
            start_date=start_date,
            end_date=end_date,
            limit=limit,
        )
    except transaction_service.InvalidDateRangeError as exc:
        raise _unprocessable(exc) from exc
    return DashboardRecentTransactionsResponse(
        items=[TransactionResponse.model_validate(t) for t in items]
    )


@router.get("/budget-overview", response_model=DashboardBudgetOverviewResponse)
def get_budget_overview(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    month: Annotated[int | None, Query(ge=1, le=12)] = None,
    year: Annotated[int | None, Query(ge=2000, le=2100)] = None,
) -> DashboardBudgetOverviewResponse:
    resolved_month, resolved_year, items, summaries, near, over = (
        dashboard_service.get_budget_overview(
            db, user_id=current_user.id, month=month, year=year
        )
    )
    return DashboardBudgetOverviewResponse(
        month=resolved_month,
        year=resolved_year,
        items=items,
        summaries=summaries,
        near_limit_count=near,
        over_budget_count=over,
    )
