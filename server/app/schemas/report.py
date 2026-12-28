from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, field_serializer


class ReportPeriod(BaseModel):
    start_date: date
    end_date: date


class ReportCurrencyTotal(BaseModel):
    currency: str
    income: Decimal
    expenses: Decimal
    net: Decimal

    @field_serializer("income", "expenses", "net")
    def serialize_money(self, value: Decimal) -> str:
        return format(value, "f")


class ReportSummaryResponse(BaseModel):
    period: ReportPeriod
    totals: list[ReportCurrencyTotal]


class IncomeVsExpensePoint(BaseModel):
    period: str
    currency: str
    income: Decimal
    expenses: Decimal

    @field_serializer("income", "expenses")
    def serialize_money(self, value: Decimal) -> str:
        return format(value, "f")


class IncomeVsExpenseResponse(BaseModel):
    period: ReportPeriod
    group_by: Literal["month", "day"]
    totals: list[ReportCurrencyTotal]
    items: list[IncomeVsExpensePoint]


class CategoryReportItem(BaseModel):
    category_id: int
    category_name: str
    currency: str
    total: Decimal
    percentage: Decimal

    @field_serializer("total", "percentage")
    def serialize_money(self, value: Decimal) -> str:
        return format(value, "f")


class CategoryReportResponse(BaseModel):
    period: ReportPeriod
    items: list[CategoryReportItem]


class MonthlyPoint(BaseModel):
    period: str
    currency: str
    income: Decimal
    expenses: Decimal
    net: Decimal

    @field_serializer("income", "expenses", "net")
    def serialize_money(self, value: Decimal) -> str:
        return format(value, "f")


class MonthlySummaryResponse(BaseModel):
    period: ReportPeriod
    items: list[MonthlyPoint]


class CsvExportMeta(BaseModel):
    filename: str
    row_count: int