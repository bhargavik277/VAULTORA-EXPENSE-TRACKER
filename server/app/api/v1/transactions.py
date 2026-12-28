from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models.transaction import Transaction, TransactionType
from app.models.user import User
from app.schemas.transaction import (
    TransactionCreate,
    TransactionListResponse,
    TransactionResponse,
    TransactionSummaryResponse,
    TransactionUpdate,
)
from app.services import transaction_service

router = APIRouter(prefix="/transactions", tags=["transactions"])


def _not_found(exc: Exception) -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))


def _unprocessable(exc: Exception) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
    )


@router.get("", response_model=TransactionListResponse)
def list_transactions(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    transaction_type: Annotated[TransactionType | None, Query(alias="type")] = None,
    category_id: Annotated[int | None, Query(gt=0)] = None,
    start_date: date | None = None,
    end_date: date | None = None,
    search: Annotated[str | None, Query(max_length=255)] = None,
) -> TransactionListResponse:
    try:
        items, total = transaction_service.list_transactions(
            db,
            user_id=current_user.id,
            limit=limit,
            offset=offset,
            transaction_type=transaction_type,
            category_id=category_id,
            start_date=start_date,
            end_date=end_date,
            search=search,
        )
    except transaction_service.InvalidDateRangeError as exc:
        raise _unprocessable(exc) from exc

    return TransactionListResponse(
        items=items,
        total=total,
        limit=limit,
        offset=offset,
        has_more=(offset + len(items)) < total,
    )


@router.post("", response_model=TransactionResponse, status_code=status.HTTP_201_CREATED)
def create_transaction(
    payload: TransactionCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Transaction:
    try:
        return transaction_service.create_transaction(
            db,
            user_id=current_user.id,
            category_id=payload.category_id,
            transaction_type=payload.type,
            amount=payload.amount,
            currency=payload.currency,
            description=payload.description,
            transaction_date=payload.transaction_date,
        )
    except transaction_service.TransactionCategoryNotFoundError as exc:
        raise _not_found(exc) from exc
    except transaction_service.CategoryTypeMismatchError as exc:
        raise _unprocessable(exc) from exc


@router.get("/summary", response_model=TransactionSummaryResponse)
def get_transaction_summary(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    start_date: date | None = None,
    end_date: date | None = None,
) -> TransactionSummaryResponse:
    try:
        totals = transaction_service.get_transaction_summary(
            db,
            user_id=current_user.id,
            start_date=start_date,
            end_date=end_date,
        )
    except transaction_service.InvalidDateRangeError as exc:
        raise _unprocessable(exc) from exc

    return TransactionSummaryResponse(
        start_date=start_date,
        end_date=end_date,
        totals=totals,
    )


@router.get("/{transaction_id}", response_model=TransactionResponse)
def get_transaction(
    transaction_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Transaction:
    try:
        return transaction_service.get_transaction(
            db, user_id=current_user.id, transaction_id=transaction_id
        )
    except transaction_service.TransactionNotFoundError as exc:
        raise _not_found(exc) from exc


@router.patch("/{transaction_id}", response_model=TransactionResponse)
def update_transaction(
    transaction_id: int,
    payload: TransactionUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Transaction:
    try:
        return transaction_service.update_transaction(
            db,
            user_id=current_user.id,
            transaction_id=transaction_id,
            payload=payload,
        )
    except (
        transaction_service.TransactionNotFoundError,
        transaction_service.TransactionCategoryNotFoundError,
    ) as exc:
        raise _not_found(exc) from exc
    except transaction_service.CategoryTypeMismatchError as exc:
        raise _unprocessable(exc) from exc


@router.delete(
    "/{transaction_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def delete_transaction(
    transaction_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    try:
        transaction_service.delete_transaction(
            db, user_id=current_user.id, transaction_id=transaction_id
        )
    except transaction_service.TransactionNotFoundError as exc:
        raise _not_found(exc) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)
