from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.budget import Budget
from app.models.category import Category

REGISTER_URL = "/api/v1/auth/register"
LOGIN_URL = "/api/v1/auth/login"
CATEGORIES_URL = "/api/v1/categories"
TRANSACTIONS_URL = "/api/v1/transactions"
BUDGETS_URL = "/api/v1/budgets"


def register(
    client: TestClient,
    email: str = "alice@example.com",
    name: str = "Alice Kumar",
    password: str = "StrongPass123",
) -> dict[str, Any]:
    response = client.post(
        REGISTER_URL, json={"name": name, "email": email, "password": password}
    )
    assert response.status_code == 201, response.text
    return response.json()


def auth_headers(
    client: TestClient,
    email: str = "alice@example.com",
    password: str = "StrongPass123",
) -> dict[str, str]:
    response = client.post(LOGIN_URL, json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def get_categories(
    client: TestClient, headers: dict[str, str]
) -> list[dict[str, Any]]:
    response = client.get(CATEGORIES_URL, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def create_custom_category(
    client: TestClient,
    headers: dict[str, str],
    name: str = "Coffee",
    category_type: str = "EXPENSE",
) -> dict[str, Any]:
    response = client.post(
        CATEGORIES_URL, headers=headers, json={"name": name, "type": category_type}
    )
    assert response.status_code == 201, response.text
    return response.json()


def create_tx(
    client: TestClient,
    headers: dict[str, str],
    *,
    category_id: int,
    tx_type: str = "EXPENSE",
    amount: str = "100.00",
    currency: str = "INR",
    transaction_date: str = "2026-12-15",
) -> dict[str, Any]:
    response = client.post(
        TRANSACTIONS_URL,
        headers=headers,
        json={
            "category_id": category_id,
            "type": tx_type,
            "amount": amount,
            "currency": currency,
            "transaction_date": transaction_date,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def create_budget_item(
    client: TestClient,
    headers: dict[str, str],
    *,
    category_id: int,
    amount_limit: str = "1000.00",
    currency: str = "INR",
    month: int = 12,
    year: int = 2026,
) -> dict[str, Any]:
    response = client.post(
        BUDGETS_URL,
        headers=headers,
        json={
            "category_id": category_id,
            "amount_limit": amount_limit,
            "currency": currency,
            "month": month,
            "year": year,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_create_list_get_update_delete_budget(
    client: TestClient, db_session: Session
) -> None:
    user = register(client)
    headers = auth_headers(client)
    food = next(
        c for c in get_categories(client, headers) if c["name"] == "Food & Dining"
    )

    created = create_budget_item(
        client,
        headers,
        category_id=food["id"],
        amount_limit="5000.00",
        currency="inr",
        month=12,
        year=2026,
    )
    assert created["user_id"] == user["id"]
    assert created["category_id"] == food["id"]
    assert created["category"]["name"] == "Food & Dining"
    assert created["amount_limit"] == "5000.00"
    assert created["currency"] == "INR"
    assert created["month"] == 12
    assert created["year"] == 2026
    assert created["amount_spent"] == "0.00"
    assert created["remaining_amount"] == "5000.00"
    assert created["percentage_used"] == "0.00"
    assert created["is_over_budget"] is False
    assert created["status"] == "ON_TRACK"

    listed = client.get(
        BUDGETS_URL, headers=headers, params={"month": 12, "year": 2026}
    )
    assert listed.status_code == 200
    body = listed.json()
    assert len(body["items"]) == 1
    assert body["items"][0]["id"] == created["id"]
    assert body["summaries"] == [
        {
            "currency": "INR",
            "total_limit": "5000.00",
            "total_spent": "0.00",
            "total_remaining": "5000.00",
            "percentage_used": "0.00",
            "budget_count": 1,
            "over_budget_count": 0,
        }
    ]

    fetched = client.get(f"{BUDGETS_URL}/{created['id']}", headers=headers)
    assert fetched.status_code == 200
    assert fetched.json()["id"] == created["id"]

    updated = client.patch(
        f"{BUDGETS_URL}/{created['id']}",
        headers=headers,
        json={"amount_limit": "6500.00"},
    )
    assert updated.status_code == 200
    assert updated.json()["amount_limit"] == "6500.00"
    assert updated.json()["remaining_amount"] == "6500.00"

    deleted = client.delete(f"{BUDGETS_URL}/{created['id']}", headers=headers)
    assert deleted.status_code == 204
    assert client.get(f"{BUDGETS_URL}/{created['id']}", headers=headers).status_code == 404
    assert db_session.get(Budget, created["id"]) is None


def test_duplicate_budget_rejected_with_409(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    food = next(
        c for c in get_categories(client, headers) if c["name"] == "Food & Dining"
    )
    create_budget_item(
        client, headers, category_id=food["id"], currency="INR", month=12, year=2026
    )

    dup = client.post(
        BUDGETS_URL,
        headers=headers,
        json={
            "category_id": food["id"],
            "amount_limit": "2000.00",
            "currency": "INR",
            "month": 12,
            "year": 2026,
        },
    )
    assert dup.status_code == 409
    assert (
        dup.json()["detail"]
        == "A budget already exists for this category, currency, and month"
    )

    # Same category & month in a different currency is allowed.
    usd = client.post(
        BUDGETS_URL,
        headers=headers,
        json={
            "category_id": food["id"],
            "amount_limit": "200.00",
            "currency": "USD",
            "month": 12,
            "year": 2026,
        },
    )
    assert usd.status_code == 201


def test_invalid_budget_inputs_rejected(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    food = next(
        c for c in get_categories(client, headers) if c["name"] == "Food & Dining"
    )

    invalid_payloads = [
        {"amount_limit": "0"},
        {"amount_limit": "-100.00"},
        {"amount_limit": "12.345"},
        {"month": 0},
        {"month": 13},
        {"year": 1999},
        {"year": 2101},
        {"currency": "XYZ"},
        {"user_id": 999},
    ]
    for extra in invalid_payloads:
        payload = {
            "category_id": food["id"],
            "amount_limit": "1000.00",
            "currency": "INR",
            "month": 12,
            "year": 2026,
            **extra,
        }
        resp = client.post(BUDGETS_URL, headers=headers, json=payload)
        assert resp.status_code == 422, extra


def test_income_category_rejected_and_foreign_category_404(
    client: TestClient,
) -> None:
    register(client, email="alice@example.com")
    register(client, email="bob@example.com", name="Bob Singh")
    alice_headers = auth_headers(client, email="alice@example.com")
    bob_headers = auth_headers(client, email="bob@example.com")

    salary = next(
        c for c in get_categories(client, alice_headers) if c["name"] == "Salary"
    )
    bob_food = next(
        c for c in get_categories(client, bob_headers) if c["name"] == "Food & Dining"
    )

    income_resp = client.post(
        BUDGETS_URL,
        headers=alice_headers,
        json={
            "category_id": salary["id"],
            "amount_limit": "1000.00",
            "currency": "INR",
            "month": 12,
            "year": 2026,
        },
    )
    assert income_resp.status_code == 422
    assert (
        income_resp.json()["detail"]
        == "Budgets can only be created for EXPENSE categories"
    )

    foreign_resp = client.post(
        BUDGETS_URL,
        headers=alice_headers,
        json={
            "category_id": bob_food["id"],
            "amount_limit": "1000.00",
            "currency": "INR",
            "month": 12,
            "year": 2026,
        },
    )
    assert foreign_resp.status_code == 404


def test_dynamic_spending_near_limit_over_budget_and_updates(
    client: TestClient,
) -> None:
    register(client)
    headers = auth_headers(client)
    categories = get_categories(client, headers)
    food = next(c for c in categories if c["name"] == "Food & Dining")
    travel = next(c for c in categories if c["name"] == "Travel")
    salary = next(c for c in categories if c["name"] == "Salary")

    food_budget = create_budget_item(
        client, headers, category_id=food["id"], amount_limit="1000.00", currency="INR"
    )
    travel_budget = create_budget_item(
        client, headers, category_id=travel["id"], amount_limit="500.00", currency="USD"
    )

    # Income transaction & out-of-month transaction must be excluded.
    create_tx(
        client,
        headers,
        category_id=salary["id"],
        tx_type="INCOME",
        amount="9000.00",
        currency="INR",
        transaction_date="2026-12-10",
    )
    create_tx(
        client,
        headers,
        category_id=food["id"],
        tx_type="EXPENSE",
        amount="500.00",
        currency="INR",
        transaction_date="2026-11-30",
    )

    # 850.00 INR in Dec 2026 -> 85.00% NEAR_LIMIT
    tx_food = create_tx(
        client,
        headers,
        category_id=food["id"],
        tx_type="EXPENSE",
        amount="850.00",
        currency="INR",
        transaction_date="2026-12-15",
    )
    # 625.00 USD in Dec 2026 -> 125.00% OVER_BUDGET, remaining -125.00
    create_tx(
        client,
        headers,
        category_id=travel["id"],
        tx_type="EXPENSE",
        amount="625.00",
        currency="USD",
        transaction_date="2026-12-20",
    )

    res = client.get(
        BUDGETS_URL, headers=headers, params={"month": 12, "year": 2026}
    ).json()
    by_id = {b["id"]: b for b in res["items"]}

    fb = by_id[food_budget["id"]]
    assert fb["amount_spent"] == "850.00"
    assert fb["remaining_amount"] == "150.00"
    assert fb["percentage_used"] == "85.00"
    assert fb["is_over_budget"] is False
    assert fb["status"] == "NEAR_LIMIT"

    tb = by_id[travel_budget["id"]]
    assert tb["amount_spent"] == "625.00"
    assert tb["remaining_amount"] == "-125.00"
    assert tb["percentage_used"] == "125.00"
    assert tb["is_over_budget"] is True
    assert tb["status"] == "OVER_BUDGET"

    # Summaries must keep INR and USD separate.
    assert res["summaries"] == [
        {
            "currency": "INR",
            "total_limit": "1000.00",
            "total_spent": "850.00",
            "total_remaining": "150.00",
            "percentage_used": "85.00",
            "budget_count": 1,
            "over_budget_count": 0,
        },
        {
            "currency": "USD",
            "total_limit": "500.00",
            "total_spent": "625.00",
            "total_remaining": "-125.00",
            "percentage_used": "125.00",
            "budget_count": 1,
            "over_budget_count": 1,
        },
    ]

    # Edit transaction -> budget spending reflects edit immediately.
    patch_tx = client.patch(
        f"{TRANSACTIONS_URL}/{tx_food['id']}",
        headers=headers,
        json={"amount": "1200.00"},
    )
    assert patch_tx.status_code == 200
    fb_after_edit = client.get(
        f"{BUDGETS_URL}/{food_budget['id']}", headers=headers
    ).json()
    assert fb_after_edit["amount_spent"] == "1200.00"
    assert fb_after_edit["remaining_amount"] == "-200.00"
    assert fb_after_edit["percentage_used"] == "120.00"
    assert fb_after_edit["is_over_budget"] is True
    assert fb_after_edit["status"] == "OVER_BUDGET"

    # Delete transaction -> budget spending drops back to 0.00.
    del_tx = client.delete(f"{TRANSACTIONS_URL}/{tx_food['id']}", headers=headers)
    assert del_tx.status_code == 204
    fb_after_del = client.get(
        f"{BUDGETS_URL}/{food_budget['id']}", headers=headers
    ).json()
    assert fb_after_del["amount_spent"] == "0.00"
    assert fb_after_del["remaining_amount"] == "1000.00"
    assert fb_after_del["status"] == "ON_TRACK"


def test_cross_user_budget_isolation_and_auth(client: TestClient) -> None:
    assert client.get(BUDGETS_URL).status_code == 401
    assert (
        client.post(
            BUDGETS_URL,
            json={"category_id": 1, "amount_limit": "100.00", "month": 12, "year": 2026},
        ).status_code
        == 401
    )
    assert client.get(f"{BUDGETS_URL}/1").status_code == 401
    assert (
        client.patch(f"{BUDGETS_URL}/1", json={"amount_limit": "200.00"}).status_code
        == 401
    )
    assert client.delete(f"{BUDGETS_URL}/1").status_code == 401

    register(client, email="alice@example.com")
    register(client, email="bob@example.com", name="Bob Singh")
    alice_headers = auth_headers(client, email="alice@example.com")
    bob_headers = auth_headers(client, email="bob@example.com")

    alice_food = next(
        c for c in get_categories(client, alice_headers) if c["name"] == "Food & Dining"
    )
    alice_budget = create_budget_item(
        client, alice_headers, category_id=alice_food["id"]
    )

    assert client.get(f"{BUDGETS_URL}/{alice_budget['id']}", headers=bob_headers).status_code == 404
    assert (
        client.patch(
            f"{BUDGETS_URL}/{alice_budget['id']}",
            headers=bob_headers,
            json={"amount_limit": "999.00"},
        ).status_code
        == 404
    )
    assert (
        client.delete(f"{BUDGETS_URL}/{alice_budget['id']}", headers=bob_headers).status_code
        == 404
    )
    assert client.get(BUDGETS_URL, headers=bob_headers).json()["items"] == []


def test_category_deletion_blocked_when_referenced_by_budget(
    client: TestClient, db_session: Session
) -> None:
    register(client)
    headers = auth_headers(client)
    custom = create_custom_category(
        client, headers, name="Cloud Hosting", category_type="EXPENSE"
    )
    budget = create_budget_item(client, headers, category_id=custom["id"])

    del_cat = client.delete(f"{CATEGORIES_URL}/{custom['id']}", headers=headers)
    assert del_cat.status_code == 409
    assert del_cat.json()["detail"] == "This category has budgets and cannot be deleted"

    retype_cat = client.patch(
        f"{CATEGORIES_URL}/{custom['id']}", headers=headers, json={"type": "INCOME"}
    )
    assert retype_cat.status_code == 409

    assert db_session.get(Category, custom["id"]) is not None
    assert db_session.get(Budget, budget["id"]) is not None

    # Once budget is deleted, category can be deleted.
    assert client.delete(f"{BUDGETS_URL}/{budget['id']}", headers=headers).status_code == 204
    assert client.delete(f"{CATEGORIES_URL}/{custom['id']}", headers=headers).status_code == 204
