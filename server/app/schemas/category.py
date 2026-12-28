from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.models.category import CategoryType


def normalize_category_name(name: str) -> str:
    """Trim and collapse whitespace so names compare consistently."""
    return " ".join(name.split())


class CategoryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=60)
    type: CategoryType

    @field_validator("name", mode="before")
    @classmethod
    def clean_name(cls, value: object) -> object:
        if isinstance(value, str):
            return normalize_category_name(value)
        return value


class CategoryUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=60)
    type: CategoryType | None = None

    @field_validator("name", mode="before")
    @classmethod
    def clean_name(cls, value: object) -> object:
        if isinstance(value, str):
            return normalize_category_name(value)
        return value

    @model_validator(mode="after")
    def require_at_least_one_field(self) -> "CategoryUpdate":
        if self.name is None and self.type is None:
            raise ValueError("Provide at least a name or type to update")
        return self


class CategoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    name: str
    type: CategoryType
    is_default: bool
    created_at: datetime
    updated_at: datetime
