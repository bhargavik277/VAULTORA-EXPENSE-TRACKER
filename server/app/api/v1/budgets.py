from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models.user import User
from app.schemas.budget import (
    BudgetCreate,
    BudgetListResponse,
    BudgetResponse,
    BudgetUpdate,
    validate_currency_code,
)
from app.schemas.transaction import normalize_currency
from app.services import budget_service

router = APIRouter(prefix="/budgets", tags=["budgets"])


def _not_found(exc: Exception) -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))


def _conflict(exc: Exception) -> HTTPException:
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc))


def _unprocessable(exc: Exception) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
    )


@router.get("", response_model=BudgetListResponse)
def list_budgets(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    month: Annotated[int | None, Query(ge=1, le=12)] = None,
    year: Annotated[int | None, Query(ge=2000, le=2100)] = None,
    currency: Annotated[str | None, Query(max_length=10)] = None,
) -> BudgetListResponse:
    cleaned_currency: str | None = None
    if currency is not None and currency.strip():
        try:
            normalized = str(normalize_currency(currency))
            cleaned_currency = validate_currency_code(normalized)
        except ValueError as exc:
            raise _unprocessable(exc) from exc

    items, summaries = budget_service.list_budgets(
        db,
        user_id=current_user.id,
        month=month,
        year=year,
        currency=cleaned_currency,
    )
    return BudgetListResponse(
        items=items,
        month=month,
        year=year,
        summaries=summaries,
    )


@router.post("", response_model=BudgetResponse, status_code=status.HTTP_201_CREATED)
def create_budget(
    payload: BudgetCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> BudgetResponse:
    try:
        return budget_service.create_budget(
            db,
            user_id=current_user.id,
            category_id=payload.category_id,
            amount_limit=payload.amount_limit,
            currency=payload.currency,
            month=payload.month,
            year=payload.year,
        )
    except budget_service.BudgetCategoryNotFoundError as exc:
        raise _not_found(exc) from exc
    except budget_service.InvalidBudgetCategoryError as exc:
        raise _unprocessable(exc) from exc
    except budget_service.DuplicateBudgetError as exc:
        raise _conflict(exc) from exc


@router.get("/{budget_id}", response_model=BudgetResponse)
def get_budget(
    budget_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> BudgetResponse:
    try:
        return budget_service.get_budget(
            db, user_id=current_user.id, budget_id=budget_id
        )
    except budget_service.BudgetNotFoundError as exc:
        raise _not_found(exc) from exc


@router.patch("/{budget_id}", response_model=BudgetResponse)
def update_budget(
    budget_id: int,
    payload: BudgetUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> BudgetResponse:
    try:
        return budget_service.update_budget(
            db,
            user_id=current_user.id,
            budget_id=budget_id,
            payload=payload,
        )
    except (
        budget_service.BudgetNotFoundError,
        budget_service.BudgetCategoryNotFoundError,
    ) as exc:
        raise _not_found(exc) from exc
    except budget_service.InvalidBudgetCategoryError as exc:
        raise _unprocessable(exc) from exc
    except budget_service.DuplicateBudgetError as exc:
        raise _conflict(exc) from exc


@router.delete(
    "/{budget_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def delete_budget(
    budget_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    try:
        budget_service.delete_budget(
            db, user_id=current_user.id, budget_id=budget_id
        )
    except budget_service.BudgetNotFoundError as exc:
        raise _not_found(exc) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)
