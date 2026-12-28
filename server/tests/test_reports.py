import csv
import io
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings

REGISTER_URL = "/api/v1/auth/register"
LOGIN_URL = "/api/v1/auth/login"
CATEGORIES_URL = "/api/v1/categories"
TRANSACTIONS_URL = "/api/v1/transactions"
REPORTS_URL = "/api/v1/reports"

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
    client: TestClient, headers: dict[str, str]
) -> list[dict[str, Any]]:
    response = client.get(CATEGORIES_URL, headers=headers)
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
    amount: str = "100.00",
    currency: str = "INR",
    description: str | None = None,
    transaction_date: str = "2026-12-15",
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


def parse_csv(body: str) -> list[list[str]]:
    return list(csv.reader(io.StringIO(body)))


def require_auth_and_isolation(client: TestClient) -> None:
    """Every reports endpoint (JSON and CSV) requires a bearer token."""
    paths = [
        "/api/v1/reports/summary",
        "/api/v1/reports/income-vs-expense",
        "/api/v1/reports/category-breakdown",
        "/api/v1/reports/monthly",
        "/api/v1/reports/summary/export.csv",
        "/api/v1/reports/income-vs-expense/export.csv",
        "/api/v1/reports/category-breakdown/export.csv",
        "/api/v1/reports/monthly/export.csv",
    ]
    for path in paths:
        assert client.get(path).status_code == 401, path


def test_reports_require_authentication(client: TestClient) -> None:
    require_auth_and_isolation(client)


def test_cross_user_isolation_on_reports_and_exports(
    client: TestClient,
) -> None:
    register(client, email="alice@example.com")
    register(client, email="bob@example.com", name="Bob Singh")
    alice_headers = auth_headers(client, email="alice@example.com")
    bob_headers = auth_headers(client, email="bob@example.com")

    alice_category = default_category(client, alice_headers, "Food & Dining")
    create_transaction(
        client,
        alice_headers,
        category_id=alice_category["id"],
        amount="999.99",
        currency="INR",
        description="Alice private",
    )

    for path in (
        "/api/v1/reports/summary",
        "/api/v1/reports/income-vs-expense",
        "/api/v1/reports/category-breakdown",
        "/api/v1/reports/monthly",
        "/api/v1/reports/summary/export.csv",
        "/api/v1/reports/income-vs-expense/export.csv",
        "/api/v1/reports/category-breakdown/export.csv",
        "/api/v1/reports/monthly/export.csv",
    ):
        response = client.get(path, headers=bob_headers)
        assert response.status_code == 200, path
        body = response.text
        assert "Alice private" not in body, path
        assert "999.99" not in body, path

    alice_summary = client.get(
        "/api/v1/reports/summary",
        headers=alice_headers,
        params={"start_date": "2026-12-01", "end_date": "2026-12-31"},
    ).json()
    assert alice_summary["totals"][0]["income"] == "0.00"
    assert alice_summary["totals"][0]["expenses"] == "999.99"


def test_summary_totals_and_currency_separation(client: TestClient) -> None:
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
        currency="INR",
        transaction_date="2026-12-05",
    )
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="1200.50",
        currency="INR",
        transaction_date="2026-12-10",
    )
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="50.00",
        currency="USD",
        transaction_date="2026-12-20",
    )

    response = client.get(
        "/api/v1/reports/summary",
        headers=headers,
        params={"start_date": "2026-12-01", "end_date": "2026-12-31"},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["period"] == {"start_date": "2026-12-01", "end_date": "2026-12-31"}
    by_currency = {item["currency"]: item for item in body["totals"]}
    assert set(by_currency) == {"INR", "USD"}
    assert by_currency["INR"]["income"] == "5000.00"
    assert by_currency["INR"]["expenses"] == "1200.50"
    assert by_currency["INR"]["net"] == "3799.50"
    # USD is never merged with INR.
    assert by_currency["USD"]["income"] == "0.00"
    assert by_currency["USD"]["expenses"] == "50.00"
    assert by_currency["USD"]["net"] == "-50.00"


def test_summary_currency_filter(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    food = default_category(client, headers, "Food & Dining")
    create_transaction(
        client, headers, category_id=food["id"], amount="100.00", currency="INR"
    )
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="20.00",
        currency="USD",
        transaction_date="2026-12-11",
    )

    response = client.get(
        "/api/v1/reports/summary",
        headers=headers,
        params={"currency": "usd"},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert [item["currency"] for item in body["totals"]] == ["USD"]
    assert body["totals"][0]["expenses"] == "20.00"

    # Case-insensitive and trimmed input is accepted.
    trimmed = client.get("/api/v1/reports/summary", headers=headers, params={"currency": " INR "})
    assert trimmed.status_code == 200
    assert trimmed.json()["totals"][0]["currency"] == "INR"

    invalid = client.get("/api/v1/reports/summary", headers=headers, params={"currency": "XXX"})
    assert invalid.status_code == 422


def test_summary_date_range_filter_and_empty(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    food = default_category(client, headers, "Food & Dining")

    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="100.00",
        transaction_date="2026-11-20",
    )
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="200.00",
        transaction_date="2026-12-05",
    )

    december = client.get(
        "/api/v1/reports/summary",
        headers=headers,
        params={"start_date": "2026-12-01", "end_date": "2026-12-31"},
    ).json()
    assert december["totals"][0]["expenses"] == "200.00"

    november = client.get(
        "/api/v1/reports/summary",
        headers=headers,
        params={"start_date": "2026-11-01", "end_date": "2026-11-30"},
    ).json()
    assert november["totals"][0]["expenses"] == "100.00"

    empty = client.get(
        "/api/v1/reports/summary",
        headers=headers,
        params={"start_date": "2026-10-01", "end_date": "2026-10-31"},
    )
    assert empty.status_code == 200
    assert empty.json()["totals"] == []

    inverted = client.get(
        "/api/v1/reports/summary",
        headers=headers,
        params={"start_date": "2026-12-31", "end_date": "2026-12-01"},
    )
    assert inverted.status_code == 422


def test_income_vs_expense_monthly_and_daily(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    food = default_category(client, headers, "Food & Dining")
    salary = default_category(client, headers, "Salary")

    create_transaction(
        client,
        headers,
        category_id=salary["id"],
        transaction_type="INCOME",
        amount="4000.00",
        currency="INR",
        transaction_date="2026-12-01",
    )
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="250.00",
        currency="INR",
        transaction_date="2026-12-10",
    )
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="350.00",
        currency="INR",
        transaction_date="2026-12-22",
    )

    monthly = client.get(
        "/api/v1/reports/income-vs-expense",
        headers=headers,
        params={
            "start_date": "2026-12-01",
            "end_date": "2026-12-31",
            "group_by": "month",
        },
    )
    assert monthly.status_code == 200, monthly.text
    body = monthly.json()
    assert body["group_by"] == "month"
    assert len(body["items"]) == 1
    point = body["items"][0]
    assert point["period"] == "2026-12"
    assert point["income"] == "4000.00"
    assert point["expenses"] == "600.00"

    daily = client.get(
        "/api/v1/reports/income-vs-expense",
        headers=headers,
        params={
            "start_date": "2026-12-10",
            "end_date": "2026-12-12",
            "group_by": "day",
        },
    )
    assert daily.status_code == 200
    days = {item["period"]: item for item in daily.json()["items"]}
    assert days["2026-12-10"]["expenses"] == "250.00"
    assert days["2026-12-11"]["expenses"] == "0.00"
    assert days["2026-12-12"]["expenses"] == "0.00"
    assert days["2026-12-10"]["income"] == "0.00"

    # Only currencies present in the range appear; no INR/USD mixing.
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="10.00",
        currency="USD",
        transaction_date="2026-12-15",
    )
    filtered = client.get(
        "/api/v1/reports/income-vs-expense",
        headers=headers,
        params={"start_date": "2026-12-01", "end_date": "2026-12-31", "currency": "USD"},
    ).json()
    assert {item["currency"] for item in filtered["items"]} == {"USD"}
    assert all(item["income"] == "0.00" for item in filtered["items"])


def test_income_vs_expense_currency_filter_excludes_other_currencies(
    client: TestClient,
) -> None:
    register(client)
    headers = auth_headers(client)
    food = default_category(client, headers, "Food & Dining")
    create_transaction(
        client, headers, category_id=food["id"], amount="100.00", currency="INR"
    )
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="5.00",
        currency="USD",
        transaction_date="2026-12-12",
    )

    response = client.get(
        "/api/v1/reports/income-vs-expense",
        headers=headers,
        params={"currency": "USD", "group_by": "day"},
    )
    assert response.status_code == 200
    body = response.json()
    assert {item["currency"] for item in body["items"]} == {"USD"}
    usd_rows = [item for item in body["items"] if item["currency"] == "USD"]
    # A filtered daily series spans the whole period, so days without USD
    # activity are present as explicit zeros and the USD day carries the value.
    assert len(usd_rows) == 31
    assert sum(1 for item in usd_rows if item["expenses"] == "5.00") == 1
    assert all(item["income"] == "0.00" for item in usd_rows)
    assert next(item for item in usd_rows if item["expenses"] == "5.00")["period"] == "2026-12-12"
    assert body["totals"][0]["currency"] == "USD"


def test_category_breakdown_excludes_income_and_is_per_currency(
    client: TestClient,
) -> None:
    register(client)
    headers = auth_headers(client)
    food = default_category(client, headers, "Food & Dining")
    travel = default_category(client, headers, "Travel")
    salary = default_category(client, headers, "Salary")

    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="300.00",
        currency="INR",
        transaction_date="2026-12-05",
    )
    create_transaction(
        client,
        headers,
        category_id=travel["id"],
        amount="200.00",
        currency="INR",
        transaction_date="2026-12-15",
    )
    create_transaction(
        client,
        headers,
        category_id=salary["id"],
        transaction_type="INCOME",
        amount="9000.00",
        currency="INR",
        transaction_date="2026-12-10",
    )
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="50.00",
        currency="USD",
        transaction_date="2026-12-20",
    )

    response = client.get(
        "/api/v1/reports/category-breakdown",
        headers=headers,
        params={"start_date": "2026-12-01", "end_date": "2026-12-31"},
    )
    assert response.status_code == 200, response.text
    items = response.json()["items"]
    assert "Salary" not in {item["category_name"] for item in items}
    inr = {item["category_name"]: item for item in items if item["currency"] == "INR"}
    assert set(inr) == {"Food & Dining", "Travel"}
    assert inr["Food & Dining"]["total"] == "300.00"
    assert inr["Food & Dining"]["percentage"] == "60.00"
    assert inr["Travel"]["percentage"] == "40.00"
    usd = [item for item in items if item["currency"] == "USD"]
    assert len(usd) == 1
    assert usd[0]["percentage"] == "100.00"

    usd_only = client.get(
        "/api/v1/reports/category-breakdown",
        headers=headers,
        params={"currency": "USD"},
    ).json()
    assert len(usd_only["items"]) == 1
    assert usd_only["items"][0]["currency"] == "USD"
    assert usd_only["items"][0]["total"] == "50.00"


def test_monthly_summary_items_and_empty(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    food = default_category(client, headers, "Food & Dining")
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="100.00",
        currency="INR",
        transaction_date="2026-11-10",
    )
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="250.00",
        currency="INR",
        transaction_date="2026-12-10",
    )

    response = client.get(
        "/api/v1/reports/monthly",
        headers=headers,
        params={"start_date": "2026-11-01", "end_date": "2026-12-31"},
    )
    assert response.status_code == 200, response.text
    items = response.json()["items"]
    # One item per currency per month, in chronological order.
    assert [(item["period"], item["currency"]) for item in items] == [
        ("2026-11", "INR"),
        ("2026-12", "INR"),
    ]
    assert items[0]["expenses"] == "100.00"
    assert items[0]["income"] == "0.00"
    assert items[0]["net"] == "-100.00"
    assert items[1]["expenses"] == "250.00"
    assert items[1]["net"] == "-250.00"

    empty = client.get(
        "/api/v1/reports/monthly",
        headers=headers,
        params={"start_date": "2027-01-01", "end_date": "2027-01-31"},
    )
    assert empty.status_code == 200
    assert empty.json()["items"] == []


def test_csv_export_summary_headers_and_values(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    food = default_category(client, headers, "Food & Dining")
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="1234.56",
        currency="INR",
        transaction_date="2026-12-15",
    )

    response = client.get(
        "/api/v1/reports/summary/export.csv",
        headers=headers,
        params={"start_date": "2026-12-01", "end_date": "2026-12-31"},
    )
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    assert "attachment; filename=\"vaultora_summary.csv\"" in response.headers[
        "content-disposition"
    ]
    rows = parse_csv(response.text)
    assert rows[0] == ["Currency", "Income", "Expenses", "Net"]
    assert rows[1] == ["INR", "0.00", "1234.56", "-1234.56"]


def test_csv_export_escaping_and_formula_injection(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)

    # Category names are user-controlled and may contain CSV metacharacters.
    spicy_name = 'Coffee, "big" and more'
    spicy = client.post(
        "/api/v1/categories",
        headers=headers,
        json={"name": spicy_name, "type": "EXPENSE"},
    )
    assert spicy.status_code == 201, spicy.text
    spicy_id = spicy.json()["id"]

    formula_name = "=cmd|' /C calc'!A0"
    formula = client.post(
        "/api/v1/categories",
        headers=headers,
        json={"name": formula_name, "type": "EXPENSE"},
    )
    assert formula.status_code == 201, formula.text
    formula_id = formula.json()["id"]

    create_transaction(
        client, headers, category_id=spicy_id, amount="10.00", transaction_date="2026-12-01"
    )
    create_transaction(
        client, headers, category_id=formula_id, amount="20.00", transaction_date="2026-12-02"
    )

    response = client.get(
        "/api/v1/reports/category-breakdown/export.csv",
        headers=headers,
        params={"start_date": "2026-12-01", "end_date": "2026-12-31"},
    )
    assert response.status_code == 200
    rows = parse_csv(response.text)
    assert rows[0] == ["Category", "Currency", "Total", "Percentage"]
    by_name = {row[0]: row for row in rows[1:]}
    assert spicy_name in by_name
    assert by_name[spicy_name][2] == "10.00"
    assert by_name[spicy_name][3] == "33.33"
    # Formula-prefixed category names are neutralised with a leading apostrophe.
    formula_key = next(key for key in by_name if key.startswith("'="))
    assert formula_key.startswith("'=")
    assert by_name[formula_key][2] == "20.00"
    # No raw formula operator remains at the start of any cell.
    assert not any(row[0].startswith("=") for row in rows[1:])
    # The file still round-trips with the standard library parser.
    assert len(rows) == 3



def test_csv_export_income_vs_expense_and_monthly(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    food = default_category(client, headers, "Food & Dining")
    salary = default_category(client, headers, "Salary")
    create_transaction(
        client,
        headers,
        category_id=salary["id"],
        transaction_type="INCOME",
        amount="3000.00",
        currency="INR",
        transaction_date="2026-12-01",
    )
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="400.00",
        currency="INR",
        transaction_date="2026-12-20",
    )

    ive = client.get(
        "/api/v1/reports/income-vs-expense/export.csv",
        headers=headers,
        params={"start_date": "2026-12-01", "end_date": "2026-12-31", "group_by": "month"},
    )
    assert ive.status_code == 200
    rows = parse_csv(ive.text)
    assert rows[0] == ["Period", "Currency", "Income", "Expenses"]
    assert rows[1] == ["2026-12", "INR", "3000.00", "400.00"]

    monthly = client.get(
        "/api/v1/reports/monthly/export.csv",
        headers=headers,
        params={"start_date": "2026-12-01", "end_date": "2026-12-31"},
    )
    assert monthly.status_code == 200
    rows = parse_csv(monthly.text)
    assert rows[0] == ["Period", "Currency", "Income", "Expenses", "Net"]
    assert rows[1] == ["2026-12", "INR", "3000.00", "400.00", "2600.00"]


def test_csv_export_empty_result_and_currency_separation(
    client: TestClient,
) -> None:
    register(client)
    headers = auth_headers(client)
    food = default_category(client, headers, "Food & Dining")
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="100.00",
        currency="INR",
        transaction_date="2026-12-15",
    )
    create_transaction(
        client,
        headers,
        category_id=food["id"],
        amount="20.00",
        currency="USD",
        transaction_date="2026-12-16",
    )

    summary = client.get(
        "/api/v1/reports/summary/export.csv",
        headers=headers,
        params={"start_date": "2026-12-01", "end_date": "2026-12-31"},
    )
    assert summary.status_code == 200
    rows = parse_csv(summary.text)
    assert rows[0] == ["Currency", "Income", "Expenses", "Net"]
    assert rows[1] == ["INR", "0.00", "100.00", "-100.00"]
    assert rows[2] == ["USD", "0.00", "20.00", "-20.00"]

    filtered = client.get(
        "/api/v1/reports/summary/export.csv",
        headers=headers,
        params={"currency": "USD"},
    )
    assert filtered.status_code == 200
    filtered_rows = parse_csv(filtered.text)
    assert [row[0] for row in filtered_rows[1:]] == ["USD"]

    empty = client.get(
        "/api/v1/reports/summary/export.csv",
        headers=headers,
        params={"start_date": "2026-10-01", "end_date": "2026-10-31"},
    )
    assert empty.status_code == 200
    empty_rows = parse_csv(empty.text)
    assert empty_rows[0] == ["Currency", "Income", "Expenses", "Net"]
    assert empty_rows[1] == ["No data", "", "", ""]


def test_csv_export_reversed_range_is_422(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    response = client.get(
        "/api/v1/reports/summary/export.csv",
        headers=headers,
        params={"start_date": "2026-12-31", "end_date": "2026-12-01"},
    )
    assert response.status_code == 422


def test_csv_export_requires_authentication(client: TestClient) -> None:
    for path in (
        "/api/v1/reports/summary/export.csv",
        "/api/v1/reports/income-vs-expense/export.csv",
        "/api/v1/reports/category-breakdown/export.csv",
        "/api/v1/reports/monthly/export.csv",
    ):
        assert client.get(path).status_code == 401, path


@pytest.mark.parametrize(
    "path",
    [
        "/api/v1/reports/summary",
        "/api/v1/reports/income-vs-expense",
        "/api/v1/reports/category-breakdown",
        "/api/v1/reports/monthly",
    ],
)
def test_report_endpoints_handle_empty_period(client: TestClient, path: str) -> None:
    register(client)
    headers = auth_headers(client)
    response = client.get(
        path,
        headers=headers,
        params={"start_date": "2027-05-01", "end_date": "2027-05-31"},
    )
    assert response.status_code == 200
    body = response.json()
    assert "totals" in body or "items" in body
    if path == "/api/v1/reports/summary":
        assert body["totals"] == []
    else:
        assert body["items"] == []


@pytest.mark.parametrize(
    ("path", "filename"),
    [
        ("/api/v1/reports/summary/export.csv", "vaultora_summary.csv"),
        ("/api/v1/reports/income-vs-expense/export.csv", "vaultora_income_vs_expense.csv"),
        ("/api/v1/reports/category-breakdown/export.csv", "vaultora_category_breakdown.csv"),
        ("/api/v1/reports/monthly/export.csv", "vaultora_monthly_summary.csv"),
    ],
)
def test_csv_exports_send_filename_and_nosniff(
    client: TestClient, path: str, filename: str
) -> None:
    register(client)
    headers = auth_headers(client)
    response = client.get(path, headers=headers)
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("text/csv")
    assert response.headers["content-disposition"] == f'attachment; filename="{filename}"'
    assert response.headers["x-content-type-options"] == "nosniff"


@pytest.mark.parametrize(
    "path",
    [
        "/api/v1/reports/summary/export.csv",
        "/api/v1/reports/income-vs-expense/export.csv",
        "/api/v1/reports/category-breakdown/export.csv",
        "/api/v1/reports/monthly/export.csv",
    ],
)
def test_csv_export_cors_exposes_content_disposition(client: TestClient, path: str) -> None:
    register(client)
    auth = auth_headers(client)
    origin = settings.cors_origins_list[0]
    response = client.get(path, headers={**auth, "Origin": origin})
    assert response.status_code == 200, response.text
    assert response.headers["access-control-allow-origin"] == origin
    exposed = response.headers["access-control-expose-headers"]
    assert "content-disposition" in exposed.lower()