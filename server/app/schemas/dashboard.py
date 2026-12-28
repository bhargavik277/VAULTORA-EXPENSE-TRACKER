from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, field_serializer

from app.schemas.budget import BudgetCurrencySummary, BudgetResponse
from app.schemas.transaction import TransactionResponse


class DashboardPeriod(BaseModel):
    start_date: date
    end_date: date


class DashboardCurrencyTotal(BaseModel):
    currency: str
    income: Decimal
    expenses: Decimal
    net: Decimal

    @field_serializer("income", "expenses", "net")
    def serialize(self, value: Decimal) -> str:
        return format(value, "f")


class DashboardOverviewResponse(BaseModel):
    period: DashboardPeriod
    totals: list[DashboardCurrencyTotal]


class DashboardTrendPoint(BaseModel):
    period: str
    currency: str
    income: Decimal
    expenses: Decimal

    @field_serializer("income", "expenses")
    def serialize(self, value: Decimal) -> str:
        return format(value, "f")


class DashboardTrendsResponse(BaseModel):
    period: DashboardPeriod
    group_by: Literal["day", "week", "month"]
    items: list[DashboardTrendPoint]


class DashboardCategoryBreakdownItem(BaseModel):
    category_id: int
    category_name: str
    currency: str
    total: Decimal
    percentage: Decimal

    @field_serializer("total", "percentage")
    def serialize(self, value: Decimal) -> str:
        return format(value, "f")


class DashboardCategoryBreakdownResponse(BaseModel):
    period: DashboardPeriod
    items: list[DashboardCategoryBreakdownItem]


class DashboardRecentTransactionsResponse(BaseModel):
    items: list[TransactionResponse]


class DashboardBudgetOverviewResponse(BaseModel):
    month: int
    year: int
    items: list[BudgetResponse]
    summaries: list[BudgetCurrencySummary]
    near_limit_count: int
    over_budget_count: int
