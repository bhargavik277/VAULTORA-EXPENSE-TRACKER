from decimal import Decimal
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.category import Category
from app.models.transaction import Transaction

REGISTER_URL = "/api/v1/auth/register"
LOGIN_URL = "/api/v1/auth/login"
TRANSACTIONS_URL = "/api/v1/transactions"
CATEGORIES_URL = "/api/v1/categories"

PASSWORD = "StrongPass123"


def register(
    client: TestClient,
    email: str = "alice@example.com",
    name: str = "Alice Kumar",
) -> dict[str, Any]:
    response = client.post(
        REGISTER_URL, json={"name": name, "email": email, "password": PASSWORD}
    )
    assert response.status_code == 201, response.text
    return response.json()


def auth_headers(
    client: TestClient, email: str = "alice@example.com"
) -> dict[str, str]:
    response = client.post(LOGIN_URL, json={"email": email, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def categories(
    client: TestClient, headers: dict[str, str], category_type: str | None = None
) -> list[dict[str, Any]]:
    params = {"type": category_type} if category_type else {}
    response = client.get(CATEGORIES_URL, headers=headers, params=params)
    assert response.status_code == 200, response.text
    return response.json()


def default_category(
    client: TestClient, headers: dict[str, str], name: str
) -> dict[str, Any]:
    return next(c for c in categories(client, headers) if c["name"] == name)


def create_transaction(
    client: TestClient,
    headers: dict[str, str],
    *,
    category_id: int,
    transaction_type: str = "EXPENSE",
    amount: str = "250.50",
    currency: str = "INR",
    description: str | None = "Lunch",
    transaction_date: str = "2026-03-15",
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "category_id": category_id,
        "type": transaction_type,
        "amount": amount,
        "currency": currency,
        "transaction_date": transaction_date,
    }
    if description is not None:
        payload["description"] = description
    response = client.post(TRANSACTIONS_URL, headers=headers, json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def test_create_expense_transaction(client: TestClient) -> None:
    user = register(client)
    headers = auth_headers(client)
    category = default_category(client, headers, "Food & Dining")

    created = create_transaction(
        client,
        headers,
        category_id=category["id"],
        transaction_type="EXPENSE",
        amount="250.50",
        description="  Team lunch  ",
    )

    assert created["user_id"] == user["id"]
    assert created["category_id"] == category["id"]
    assert created["category"]["name"] == "Food & Dining"
    assert created["type"] == "EXPENSE"
    assert created["amount"] == "250.50"
    assert created["currency"] == "INR"
    assert created["description"] == "Team lunch"
    assert created["transaction_date"] == "2026-03-15"
    assert set(created).issuperset(
        {"id", "created_at", "updated_at", "category_id", "category"}
    )


def test_create_income_transaction(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    salary = default_category(client, headers, "Salary")

    created = create_transaction(
        client,
        headers,
        category_id=salary["id"],
        transaction_type="INCOME",
        amount="50000.00",
        currency="inr",
        description=None,
    )

    assert created["type"] == "INCOME"
    assert created["currency"] == "INR"
    assert created["description"] is None
    assert created["amount"] == "50000.00"


def test_zero_and_negative_amounts_are_rejected(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    category = default_category(client, headers, "Food & Dining")

    for amount in ("0", "0.00", "-1", "-0.01", "-250.50"):
        response = client.post(
            TRANSACTIONS_URL,
            headers=headers,
            json={
                "category_id": category["id"],
                "type": "EXPENSE",
                "amount": amount,
                "currency": "INR",
                "transaction_date": "2026-03-15",
            },
        )
        assert response.status_code == 422, amount


def test_invalid_amounts_and_currencies_are_rejected(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    category = default_category(client, headers, "Food & Dining")

    invalid_payloads = [
        {"amount": "12.345", "currency": "INR"},
        {"amount": "abc", "currency": "INR"},
        {"amount": "10", "currency": "XXX"},
        {"amount": "10", "currency": "RUPEE"},
        {"amount": "10", "currency": "12"},
        {"amount": "10", "currency": ""},
        {"amount": "10", "currency": None},
        {"amount": "10", "currency": "INR", "user_id": 99},
        {"amount": "10", "currency": "INR", "type": "TRANSFER"},
        {"amount": "10", "currency": "INR", "type": "expense"},
        {"amount": "10", "currency": "INR", "category_id": 0},
        {"amount": "10", "currency": "INR", "transaction_date": "15-03-2026"},
    ]
    for fields in invalid_payloads:
        payload = {
            "category_id": category["id"],
            "type": "EXPENSE",
            "amount": "10",
            "currency": "INR",
            "transaction_date": "2026-03-15",
            **fields,
        }
        response = client.post(TRANSACTIONS_URL, headers=headers, json=payload)
        assert response.status_code == 422, (fields, response.text)


def test_currency_is_normalized_to_upper_case(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    category = default_category(client, headers, "Salary")

    created = create_transaction(
        client,
        headers,
        category_id=category["id"],
        transaction_type="INCOME",
        currency=" usd ",
    )

    assert created["currency"] == "USD"


def test_category_must_belong_to_current_user(client: TestClient) -> None:
    register(client, email="alice@example.com", name="Alice Kumar")
    register(client, email="bob@example.com", name="Bob Singh")
    alice_headers = auth_headers(client, email="alice@example.com")
    bob_headers = auth_headers(client, email="bob@example.com")

    alice_category = default_category(client, alice_headers, "Food & Dining")

    response = client.post(
        TRANSACTIONS_URL,
        headers=bob_headers,
        json={
            "category_id": alice_category["id"],
            "type": "EXPENSE",
            "amount": "100.00",
            "currency": "INR",
            "transaction_date": "2026-03-15",
        },
    )
    assert response.status_code == 404
    assert response.json()["detail"] == "Category not found"

    unknown = client.post(
        TRANSACTIONS_URL,
        headers=alice_headers,
        json={
            "category_id": 999999,
            "type": "EXPENSE",
            "amount": "100.00",
            "currency": "INR",
            "transaction_date": "2026-03-15",
        },
    )
    assert unknown.status_code == 404


def test_category_type_must_match_transaction_type(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    expense_category = default_category(client, headers, "Food & Dining")

    response = client.post(
        TRANSACTIONS_URL,
        headers=headers,
        json={
            "category_id": expense_category["id"],
            "type": "INCOME",
            "amount": "100.00",
            "currency": "INR",
            "transaction_date": "2026-03-15",
        },
    )
    assert response.status_code == 422
    assert response.json()["detail"] == (
        "Category type does not match the transaction type"
    )


def test_list_pagination_and_default_sorting(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    food = default_category(client, headers, "Food & Dining")

    dates = ["2026-03-01", "2026-03-10", "2026-03-05", "2026-03-20"]
    for index, day in enumerate(dates):
        create_transaction(
            client,
            headers,
            category_id=food["id"],
            amount=f"{100 + index}.00",
            description=f"Item {index}",
            transaction_date=day,
        )

    response = client.get(TRANSACTIONS_URL, headers=headers, params={"limit": 2})
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 4
    assert body["limit"] == 2
    assert body["offset"] == 0
    assert body["has_more"] is True
    assert [item["transaction_date"] for item in body["items"]] == [
        "2026-03-20",
        "2026-03-10",
    ]

    second = client.get(
        TRANSACTIONS_URL, headers=headers, params={"limit": 2, "offset": 2}
    ).json()
    assert second["total"] == 4
    assert second["has_more"] is False
    assert [item["transaction_date"] for item in second["items"]] == [
        "2026-03-05",
        "2026-03-01",
    ]

    empty = client.get(
        TRANSACTIONS_URL, headers=headers, params={"offset": 10}
    ).json()
    assert empty["items"] == []
    assert empty["total"] == 4
    assert empty["has_more"] is False

    invalid = client.get(TRANSACTIONS_URL, headers=headers, params={"limit": 0})
    assert invalid.status_code == 422
    invalid_offset = client.get(
        TRANSACTIONS_URL, headers=headers, params={"offset": -1}
    )
    assert invalid_offset.status_code == 422


def test_type_category_and_date_filters(client: TestClient) -> None:
    # Dates are checked against the API's inclusive range filters.
    register(client)
    headers = auth_headers(client)
    food = default_category(client, headers, "Food & Dining")
    travel = default_category(client, headers, "Travel")
    salary = default_category(client, headers, "Salary")

    expense = create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="100.00",
        transaction_date="2026-03-01",
    )
    travel_expense = create_transaction(
        client,
        headers,
        category_id=travel["id"],
        amount="200.00",
        transaction_date="2026-03-10",
    )
    income = create_transaction(
        client,
        headers,
        category_id=salary["id"],
        transaction_type="INCOME",
        amount="300.00",
        transaction_date="2026-03-20",
    )

    def ids(**params: Any) -> list[int]:
        response = client.get(TRANSACTIONS_URL, headers=headers, params=params)
        assert response.status_code == 200, response.text
        return [item["id"] for item in response.json()["items"]]

    assert ids(type="EXPENSE") == [travel_expense["id"], expense["id"]]
    assert ids(type="INCOME") == [income["id"]]
    assert ids(category_id=travel["id"]) == [travel_expense["id"]]
    assert ids(start_date="2026-03-05") == [income["id"], travel_expense["id"]]
    assert ids(end_date="2026-03-10") == [travel_expense["id"], expense["id"]]
    assert ids(start_date="2026-03-02", end_date="2026-03-15") == [
        travel_expense["id"]
    ]

    inverted = client.get(
        TRANSACTIONS_URL,
        headers=headers,
        params={"start_date": "2026-03-20", "end_date": "2026-03-01"},
    )
    assert inverted.status_code == 422
    assert inverted.json()["detail"] == "start_date must be on or before end_date"


def test_search_filter(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    food = default_category(client, headers, "Food & Dining")

    match = create_transaction(
        client,
        headers,
        category_id=food["id"],
        description="Coffee with team",
    )
    create_transaction(
        client, headers, category_id=food["id"], description="Groceries"
    )
    create_transaction(
        client, headers, category_id=food["id"], description=None
    )

    response = client.get(
        TRANSACTIONS_URL, headers=headers, params={"search": "coffee"}
    )
    assert response.status_code == 200
    assert [item["id"] for item in response.json()["items"]] == [match["id"]]
    assert response.json()["total"] == 1

    none = client.get(
        TRANSACTIONS_URL, headers=headers, params={"search": "nothing-matches"}
    )
    assert none.json()["items"] == []
    assert none.json()["total"] == 0

    # Wildcards in the search text are treated literally.
    literal = client.get(
        TRANSACTIONS_URL, headers=headers, params={"search": "%"}
    )
    assert literal.json()["total"] == 0


def test_get_update_and_delete_transaction(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    food = default_category(client, headers, "Food & Dining")
    salary = default_category(client, headers, "Salary")

    created = create_transaction(
        client, headers, category_id=food["id"], amount="100.00"
    )

    fetched = client.get(f"{TRANSACTIONS_URL}/{created['id']}", headers=headers)
    assert fetched.status_code == 200
    assert fetched.json() == created

    updated = client.patch(
        f"{TRANSACTIONS_URL}/{created['id']}",
        headers=headers,
        json={
            "amount": "175.25",
            "description": "Updated note",
            "transaction_date": "2026-04-01",
        },
    )
    assert updated.status_code == 200, updated.text
    body = updated.json()
    assert body["amount"] == "175.25"
    assert body["description"] == "Updated note"
    assert body["transaction_date"] == "2026-04-01"
    assert body["category_id"] == food["id"]

    cleared = client.patch(
        f"{TRANSACTIONS_URL}/{created['id']}",
        headers=headers,
        json={"description": None},
    )
    assert cleared.status_code == 200
    assert cleared.json()["description"] is None

    retyped = client.patch(
        f"{TRANSACTIONS_URL}/{created['id']}",
        headers=headers,
        json={"type": "INCOME", "category_id": salary["id"], "currency": "USD"},
    )
    assert retyped.status_code == 200
    assert retyped.json()["type"] == "INCOME"
    assert retyped.json()["category"]["name"] == "Salary"
    assert retyped.json()["currency"] == "USD"

    mismatch = client.patch(
        f"{TRANSACTIONS_URL}/{created['id']}",
        headers=headers,
        json={"category_id": food["id"]},
    )
    assert mismatch.status_code == 422

    invalid_amount = client.patch(
        f"{TRANSACTIONS_URL}/{created['id']}",
        headers=headers,
        json={"amount": "0"},
    )
    assert invalid_amount.status_code == 422

    empty_patch = client.patch(
        f"{TRANSACTIONS_URL}/{created['id']}", headers=headers, json={}
    )
    assert empty_patch.status_code == 422

    deleted = client.delete(f"{TRANSACTIONS_URL}/{created['id']}", headers=headers)
    assert deleted.status_code == 204
    assert deleted.content == b""

    gone = client.get(f"{TRANSACTIONS_URL}/{created['id']}", headers=headers)
    assert gone.status_code == 404
    assert gone.json()["detail"] == "Transaction not found"


def test_cross_user_access_is_rejected(client: TestClient) -> None:
    register(client, email="alice@example.com", name="Alice Kumar")
    register(client, email="bob@example.com", name="Bob Singh")
    alice_headers = auth_headers(client, email="alice@example.com")
    bob_headers = auth_headers(client, email="bob@example.com")
    alice_category = default_category(client, alice_headers, "Food & Dining")

    alice_transaction = create_transaction(
        client, alice_headers, category_id=alice_category["id"]
    )

    bob_list = client.get(TRANSACTIONS_URL, headers=bob_headers)
    assert bob_list.status_code == 200
    assert bob_list.json()["items"] == []
    assert bob_list.json()["total"] == 0

    assert (
        client.get(
            f"{TRANSACTIONS_URL}/{alice_transaction['id']}", headers=bob_headers
        ).status_code
        == 404
    )
    assert (
        client.patch(
            f"{TRANSACTIONS_URL}/{alice_transaction['id']}",
            headers=bob_headers,
            json={"amount": "1.00"},
        ).status_code
        == 404
    )
    assert (
        client.delete(
            f"{TRANSACTIONS_URL}/{alice_transaction['id']}", headers=bob_headers
        ).status_code
        == 404
    )

    unchanged = client.get(
        f"{TRANSACTIONS_URL}/{alice_transaction['id']}", headers=alice_headers
    )
    assert unchanged.status_code == 200
    assert unchanged.json()["amount"] == "250.50"

    filtered = client.get(
        TRANSACTIONS_URL, headers=bob_headers, params={"category_id": alice_category["id"]}
    )
    assert filtered.status_code == 200
    assert filtered.json()["items"] == []


def test_summary_totals_and_date_range(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    food = default_category(client, headers, "Food & Dining")
    salary = default_category(client, headers, "Salary")

    create_transaction(
        client,
        headers,
        category_id=salary["id"],
        transaction_type="INCOME",
        amount="5000.00",
        transaction_date="2026-03-01",
    )
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="1250.75",
        transaction_date="2026-03-10",
    )
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="249.25",
        transaction_date="2026-03-15",
    )
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="999.00",
        transaction_date="2026-04-01",
    )

    response = client.get(f"{TRANSACTIONS_URL}/summary", headers=headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["start_date"] is None
    assert body["end_date"] is None
    assert body["totals"] == [
        {"currency": "INR", "income": "5000.00", "expenses": "2499.00", "net": "2501.00"}
    ]

    march = client.get(
        f"{TRANSACTIONS_URL}/summary",
        headers=headers,
        params={"start_date": "2026-03-01", "end_date": "2026-03-31"},
    ).json()
    assert march["start_date"] == "2026-03-01"
    assert march["end_date"] == "2026-03-31"
    assert march["totals"] == [
        {"currency": "INR", "income": "5000.00", "expenses": "1500.00", "net": "3500.00"}
    ]

    future = client.get(
        f"{TRANSACTIONS_URL}/summary",
        headers=headers,
        params={"start_date": "2027-01-01"},
    ).json()
    assert future["totals"] == []

    inverted = client.get(
        f"{TRANSACTIONS_URL}/summary",
        headers=headers,
        params={"start_date": "2026-04-01", "end_date": "2026-03-01"},
    )
    assert inverted.status_code == 422


def test_summary_keeps_currencies_separate(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    food = default_category(client, headers, "Food & Dining")
    salary = default_category(client, headers, "Salary")

    create_transaction(
        client,
        headers,
        category_id=salary["id"],
        transaction_type="INCOME",
        amount="1000.00",
        currency="INR",
    )
    create_transaction(
        client,
        headers,
        category_id=salary["id"],
        transaction_type="INCOME",
        amount="200.00",
        currency="USD",
    )
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="150.00",
        currency="INR",
    )
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="50.00",
        currency="USD",
    )
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="0.10",
        currency="EUR",
    )

    body = client.get(f"{TRANSACTIONS_URL}/summary", headers=headers).json()
    assert body["totals"] == [
        {"currency": "EUR", "income": "0.00", "expenses": "0.10", "net": "-0.10"},
        {"currency": "INR", "income": "1000.00", "expenses": "150.00", "net": "850.00"},
        {"currency": "USD", "income": "200.00", "expenses": "50.00", "net": "150.00"},
    ]


def test_summary_is_scoped_to_current_user(client: TestClient) -> None:
    register(client, email="alice@example.com", name="Alice Kumar")
    register(client, email="bob@example.com", name="Bob Singh")
    alice_headers = auth_headers(client, email="alice@example.com")
    bob_headers = auth_headers(client, email="bob@example.com")
    alice_category = default_category(client, alice_headers, "Salary")

    create_transaction(
        client,
        alice_headers,
        category_id=alice_category["id"],
        transaction_type="INCOME",
        amount="1000.00",
    )

    bob_summary = client.get(f"{TRANSACTIONS_URL}/summary", headers=bob_headers)
    assert bob_summary.status_code == 200
    assert bob_summary.json()["totals"] == []


def test_category_with_transactions_cannot_be_deleted(
    client: TestClient, db_session: Session
) -> None:
    register(client)
    headers = auth_headers(client)

    created_category = client.post(
        CATEGORIES_URL, headers=headers, json={"name": "Coffee", "type": "EXPENSE"}
    )
    assert created_category.status_code == 201
    category = created_category.json()

    create_transaction(client, headers, category_id=category["id"])

    deleted = client.delete(f"{CATEGORIES_URL}/{category['id']}", headers=headers)
    assert deleted.status_code == 409
    assert deleted.json()["detail"] == (
        "This category has transactions and cannot be deleted"
    )

    still_there = client.get(f"{CATEGORIES_URL}/{category['id']}", headers=headers)
    assert still_there.status_code == 200

    transaction_count = db_session.scalar(
        select(func.count()).select_from(Transaction)
    )
    assert transaction_count == 1

    retyped = client.patch(
        f"{CATEGORIES_URL}/{category['id']}",
        headers=headers,
        json={"type": "INCOME"},
    )
    assert retyped.status_code == 409
    assert retyped.json()["detail"] == (
        "Category type cannot be changed while it has transactions"
    )

    renamed = client.patch(
        f"{CATEGORIES_URL}/{category['id']}",
        headers=headers,
        json={"name": "Cafes"},
    )
    assert renamed.status_code == 200
    assert renamed.json()["name"] == "Cafes"

    listed = client.get(TRANSACTIONS_URL, headers=headers).json()
    assert listed["items"][0]["category"]["name"] == "Cafes"

    # Default categories stay protected even when they have transactions.
    default = default_category(client, headers, "Food & Dining")
    create_transaction(client, headers, category_id=default["id"])
    default_delete = client.delete(
        f"{CATEGORIES_URL}/{default['id']}", headers=headers
    )
    assert default_delete.status_code == 403


def test_category_can_be_deleted_after_transactions_are_removed(
    client: TestClient,
) -> None:
    register(client)
    headers = auth_headers(client)

    category = client.post(
        CATEGORIES_URL, headers=headers, json={"name": "Coffee", "type": "EXPENSE"}
    ).json()
    transaction = create_transaction(client, headers, category_id=category["id"])

    client.delete(f"{TRANSACTIONS_URL}/{transaction['id']}", headers=headers)

    deleted = client.delete(f"{CATEGORIES_URL}/{category['id']}", headers=headers)
    assert deleted.status_code == 204


def test_transactions_require_authentication(client: TestClient) -> None:
    assert client.get(TRANSACTIONS_URL).status_code == 401
    assert client.get(f"{TRANSACTIONS_URL}/summary").status_code == 401
    assert client.get(f"{TRANSACTIONS_URL}/1").status_code == 401
    assert (
        client.post(
            TRANSACTIONS_URL,
            json={
                "category_id": 1,
                "type": "EXPENSE",
                "amount": "10.00",
                "currency": "INR",
                "transaction_date": "2026-03-15",
            },
        ).status_code
        == 401
    )
    assert (
        client.patch(
            f"{TRANSACTIONS_URL}/1", json={"amount": "20.00"}
        ).status_code
        == 401
    )
    assert client.delete(f"{TRANSACTIONS_URL}/1").status_code == 401


def test_transaction_ownership_uses_authenticated_user(
    client: TestClient, db_session: Session
) -> None:
    register(client, email="alice@example.com", name="Alice Kumar")
    register(client, email="bob@example.com", name="Bob Singh")
    alice_headers = auth_headers(client, email="alice@example.com")
    bob_headers = auth_headers(client, email="bob@example.com")
    food = default_category(client, alice_headers, "Food & Dining")

    created = create_transaction(
        client,
        alice_headers,
        category_id=food["id"],
    )

    stored = db_session.get(Transaction, created["id"])
    assert stored is not None
    alice_id = db_session.scalar(
        select(Category.user_id).where(Category.id == food["id"])
    )
    assert stored.user_id == alice_id
    assert stored.amount == Decimal("250.50")

    with_bob_headers = client.get(
        f"{TRANSACTIONS_URL}/{created['id']}", headers=bob_headers
    )
    assert with_bob_headers.status_code == 404
