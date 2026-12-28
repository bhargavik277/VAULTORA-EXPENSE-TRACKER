from datetime import date, datetime
from decimal import Decimal
from typing import Annotated

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_serializer,
    field_validator,
    model_validator,
)

from app.models.category import CategoryType
from app.models.transaction import TransactionType

# Currencies the API accepts. Amounts are always kept separate per currency.
SUPPORTED_CURRENCIES: tuple[str, ...] = (
    "INR",
    "USD",
    "EUR",
    "GBP",
    "AED",
    "SGD",
    "AUD",
    "CAD",
    "JPY",
)

APPROVED_CURRENCIES = frozenset(SUPPORTED_CURRENCIES)

# Bound to the database Numeric(14, 2) column.
PositiveAmount = Annotated[
    Decimal,
    Field(gt=0, max_digits=14, decimal_places=2, allow_inf_nan=False),
]


def normalize_currency(value: object) -> object:
    if isinstance(value, str):
        return value.strip().upper()
    return value


def normalize_description(value: object) -> object:
    if isinstance(value, str):
        cleaned = value.strip()
        return cleaned or None
    return value


class CategoryBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    type: CategoryType


class TransactionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category_id: int = Field(gt=0)
    type: TransactionType
    amount: PositiveAmount
    currency: str = "INR"
    description: str | None = Field(default=None, max_length=255)
    transaction_date: date

    @field_validator("currency")
    @classmethod
    def check_currency(cls, value: str) -> str:
        normalized = normalize_currency(value)
        if normalized not in APPROVED_CURRENCIES:
            supported = ", ".join(SUPPORTED_CURRENCIES)
            raise ValueError(f"Unsupported currency code. Supported codes: {supported}")
        return normalized

    @field_validator("description", mode="before")
    @classmethod
    def clean_description(cls, value: object) -> object:
        return normalize_description(value)


class TransactionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category_id: int | None = Field(default=None, gt=0)
    type: TransactionType | None = None
    amount: PositiveAmount | None = None
    currency: str | None = None
    description: str | None = Field(default=None, max_length=255)
    transaction_date: date | None = None

    @field_validator("currency")
    @classmethod
    def check_currency(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = normalize_currency(value)
        if normalized not in APPROVED_CURRENCIES:
            supported = ", ".join(SUPPORTED_CURRENCIES)
            raise ValueError(f"Unsupported currency code. Supported codes: {supported}")
        return normalized

    @field_validator("description", mode="before")
    @classmethod
    def clean_description(cls, value: object) -> object:
        return normalize_description(value)

    @model_validator(mode="after")
    def require_at_least_one_field(self) -> "TransactionUpdate":
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update")
        return self


class TransactionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    category_id: int
    category: CategoryBrief
    type: TransactionType
    amount: Decimal
    currency: str
    description: str | None
    transaction_date: date
    created_at: datetime
    updated_at: datetime

    @field_serializer("amount")
    def serialize_amount(self, value: Decimal) -> str:
        return format(value, "f")


class TransactionListResponse(BaseModel):
    items: list[TransactionResponse]
    total: int
    limit: int
    offset: int
    has_more: bool


class CurrencySummary(BaseModel):
    currency: str
    income: Decimal
    expenses: Decimal
    net: Decimal

    @field_serializer("income", "expenses", "net")
    def serialize_totals(self, value: Decimal) -> str:
        return format(value, "f")


class TransactionSummaryResponse(BaseModel):
    start_date: date | None
    end_date: date | None
    totals: list[CurrencySummary]
