from datetime import datetime
from decimal import Decimal
from enum import StrEnum

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_serializer,
    field_validator,
    model_validator,
)

from app.schemas.transaction import (
    APPROVED_CURRENCIES,
    SUPPORTED_CURRENCIES,
    CategoryBrief,
    PositiveAmount,
    normalize_currency,
)


class BudgetStatus(StrEnum):
    ON_TRACK = "ON_TRACK"
    NEAR_LIMIT = "NEAR_LIMIT"
    OVER_BUDGET = "OVER_BUDGET"


def validate_currency_code(value: str) -> str:
    if value not in APPROVED_CURRENCIES:
        supported = ", ".join(SUPPORTED_CURRENCIES)
        raise ValueError(f"Unsupported currency code. Supported codes: {supported}")
    return value


class BudgetCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category_id: int = Field(gt=0)
    amount_limit: PositiveAmount
    currency: str = "INR"
    month: int = Field(ge=1, le=12)
    year: int = Field(ge=2000, le=2100)

    @field_validator("currency", mode="before")
    @classmethod
    def clean_currency(cls, value: object) -> object:
        return normalize_currency(value)

    @field_validator("currency")
    @classmethod
    def check_currency(cls, value: str) -> str:
        return validate_currency_code(value)


class BudgetUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category_id: int | None = Field(default=None, gt=0)
    amount_limit: PositiveAmount | None = None
    currency: str | None = None
    month: int | None = Field(default=None, ge=1, le=12)
    year: int | None = Field(default=None, ge=2000, le=2100)

    @field_validator("currency", mode="before")
    @classmethod
    def clean_currency(cls, value: object) -> object:
        return normalize_currency(value)

    @field_validator("currency")
    @classmethod
    def check_currency(cls, value: str | None) -> str | None:
        if value is not None:
            return validate_currency_code(value)
        return value

    @model_validator(mode="after")
    def validate_fields(self) -> "BudgetUpdate":
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update")
        for field_name in self.model_fields_set:
            if getattr(self, field_name) is None:
                raise ValueError(f"{field_name} cannot be null")
        return self


class BudgetResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    category_id: int
    category: CategoryBrief
    amount_limit: Decimal
    currency: str
    month: int
    year: int
    amount_spent: Decimal
    remaining_amount: Decimal
    percentage_used: Decimal
    is_over_budget: bool
    status: BudgetStatus
    created_at: datetime
    updated_at: datetime

    @field_serializer(
        "amount_limit", "amount_spent", "remaining_amount", "percentage_used"
    )
    def serialize_decimals(self, value: Decimal) -> str:
        return format(value, "f")


class BudgetCurrencySummary(BaseModel):
    currency: str
    total_limit: Decimal
    total_spent: Decimal
    total_remaining: Decimal
    percentage_used: Decimal
    budget_count: int
    over_budget_count: int

    @field_serializer(
        "total_limit", "total_spent", "total_remaining", "percentage_used"
    )
    def serialize_decimals(self, value: Decimal) -> str:
        return format(value, "f")


class BudgetListResponse(BaseModel):
    items: list[BudgetResponse]
    month: int | None
    year: int | None
    summaries: list[BudgetCurrencySummary]
