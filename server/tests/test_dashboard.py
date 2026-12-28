
from fastapi.testclient import TestClient

REGISTER_URL = "/api/v1/auth/register"
LOGIN_URL = "/api/v1/auth/login"
CATEGORIES_URL = "/api/v1/categories"
TRANSACTIONS_URL = "/api/v1/transactions"
BUDGETS_URL = "/api/v1/budgets"
DASHBOARD_URL = "/api/v1/dashboard"


def register(client, email="alice@example.com", name="Alice Kumar", password="StrongPass123"):
    r = client.post(REGISTER_URL, json={"name": name, "email": email, "password": password})
    assert r.status_code == 201, r.text
    return r.json()


def auth_headers(client, email="alice@example.com", password="StrongPass123"):
    r = client.post(LOGIN_URL, json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def get_categories(client, headers):
    r = client.get(CATEGORIES_URL, headers=headers)
    assert r.status_code == 200, r.text
    return r.json()


def create_tx(client, headers, *, category_id, tx_type="EXPENSE", amount="100.00",
              currency="INR", transaction_date="2026-12-15", description=None):
    payload = {
        "category_id": category_id,
        "type": tx_type,
        "amount": amount,
        "currency": currency,
        "transaction_date": transaction_date,
    }
    if description is not None:
        payload["description"] = description
    r = client.post(TRANSACTIONS_URL, headers=headers, json=payload)
    assert r.status_code == 201, r.text
    return r.json()


def create_budget(client, headers, *, category_id, amount_limit="1000.00",
                  currency="INR", month=12, year=2026):
    r = client.post(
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
    assert r.status_code == 201, r.text
    return r.json()


def test_dashboard_requires_auth(client: TestClient) -> None:
    paths = [
        "/overview",
        "/trends",
        "/category-breakdown",
        "/recent-transactions",
        "/budget-overview",
    ]
    for path in paths:
        assert client.get(f"{DASHBOARD_URL}{path}").status_code == 401


def test_overview_currency_separation_and_totals(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    cats = get_categories(client, headers)
    food = next(c for c in cats if c["name"] == "Food & Dining")
    salary = next(c for c in cats if c["name"] == "Salary")

    create_tx(client, headers, category_id=salary["id"], tx_type="INCOME",
              amount="5000.00", currency="INR", transaction_date="2026-12-10")
    create_tx(client, headers, category_id=food["id"], tx_type="EXPENSE",
              amount="1200.00", currency="INR", transaction_date="2026-12-15")
    create_tx(client, headers, category_id=food["id"], tx_type="EXPENSE",
              amount="50.00", currency="USD", transaction_date="2026-12-20")

    r = client.get(f"{DASHBOARD_URL}/overview", headers=headers,
                   params={"start_date": "2026-12-01", "end_date": "2026-12-31"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["period"] == {"start_date": "2026-12-01", "end_date": "2026-12-31"}
    by_cur = {t["currency"]: t for t in body["totals"]}
    assert by_cur["INR"]["income"] == "5000.00"
    assert by_cur["INR"]["expenses"] == "1200.00"
    assert by_cur["INR"]["net"] == "3800.00"
    assert by_cur["USD"]["income"] == "0.00"
    assert by_cur["USD"]["expenses"] == "50.00"
    assert by_cur["USD"]["net"] == "-50.00"


def test_overview_empty_period(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    r = client.get(f"{DASHBOARD_URL}/overview", headers=headers,
                   params={"start_date": "2026-11-01", "end_date": "2026-11-30"})
    assert r.status_code == 200
    assert r.json()["totals"] == []


def test_overview_invalid_date_range(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    r = client.get(f"{DASHBOARD_URL}/overview", headers=headers,
                   params={"start_date": "2026-12-31", "end_date": "2026-12-01"})
    assert r.status_code == 422


def test_trends_grouping_and_empty_periods(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    cats = get_categories(client, headers)
    food = next(c for c in cats if c["name"] == "Food & Dining")
    create_tx(client, headers, category_id=food["id"], tx_type="EXPENSE",
              amount="100.00", currency="INR", transaction_date="2026-12-05")
    create_tx(client, headers, category_id=food["id"], tx_type="EXPENSE",
              amount="200.00", currency="INR", transaction_date="2026-12-20")

    r = client.get(f"{DASHBOARD_URL}/trends", headers=headers,
                                       params={
                        "start_date": "2026-12-01",
                        "end_date": "2026-12-31",
                        "group_by": "month",
                    })
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["group_by"] == "month"
    # single month bucket
    periods = {i["period"] for i in body["items"]}
    assert "2026-12" in periods
    dec_items = [i for i in body["items"] if i["period"] == "2026-12"]
    assert len(dec_items) == 1
    assert dec_items[0]["expenses"] == "300.00"
    assert dec_items[0]["income"] == "0.00"

    r2 = client.get(
        f"{DASHBOARD_URL}/trends",
        headers=headers,
        params={
            "start_date": "2026-12-01",
            "end_date": "2026-12-03",
            "group_by": "day",
        },
    )
    assert r2.status_code == 200
    # no transactions in range -> no currencies -> items empty
    assert r2.json()["items"] == []

    # invalid group_by
    r3 = client.get(f"{DASHBOARD_URL}/trends", headers=headers,
                    params={
                        "start_date": "2026-12-01",
                        "end_date": "2026-12-31",
                        "group_by": "year",
                    })
    assert r3.status_code == 422


def test_category_breakdown_excludes_income_and_percentages(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    cats = get_categories(client, headers)
    food = next(c for c in cats if c["name"] == "Food & Dining")
    travel = next(c for c in cats if c["name"] == "Travel")
    salary = next(c for c in cats if c["name"] == "Salary")

    create_tx(client, headers, category_id=food["id"], tx_type="EXPENSE",
              amount="300.00", currency="INR", transaction_date="2026-12-15")
    create_tx(client, headers, category_id=travel["id"], tx_type="EXPENSE",
              amount="200.00", currency="INR", transaction_date="2026-12-20")
    create_tx(client, headers, category_id=salary["id"], tx_type="INCOME",
              amount="9000.00", currency="INR", transaction_date="2026-12-10")

    r = client.get(f"{DASHBOARD_URL}/category-breakdown", headers=headers,
                   params={"start_date": "2026-12-01", "end_date": "2026-12-31"})
    assert r.status_code == 200, r.text
    items = r.json()["items"]
    names = {i["category_name"] for i in items}
    assert "Salary" not in names
    assert {i["category_name"] for i in items} == {"Food & Dining", "Travel"}
    by_name = {i["category_name"]: i for i in items}
    assert by_name["Food & Dining"]["total"] == "300.00"
    assert by_name["Food & Dining"]["percentage"] == "60.00"
    assert by_name["Travel"]["percentage"] == "40.00"

    # currency separation: percentages per currency
    create_tx(client, headers, category_id=food["id"], tx_type="EXPENSE",
              amount="50.00", currency="USD", transaction_date="2026-12-22")
    r2 = client.get(f"{DASHBOARD_URL}/category-breakdown", headers=headers,
                    params={"start_date": "2026-12-01", "end_date": "2026-12-31"})
    usd_items = [i for i in r2.json()["items"] if i["currency"] == "USD"]
    assert len(usd_items) == 1
    assert usd_items[0]["percentage"] == "100.00"


def test_recent_transactions_ordering_and_limit(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    cats = get_categories(client, headers)
    food = next(c for c in cats if c["name"] == "Food & Dining")
    for i in range(5):
        create_tx(client, headers, category_id=food["id"], tx_type="EXPENSE",
                  amount="10.00", currency="INR",
                  transaction_date=f"2026-12-{10 + i:02d}",
                  description=f"tx{i}")

    r = client.get(f"{DASHBOARD_URL}/recent-transactions", headers=headers,
                   params={"limit": 3})
    assert r.status_code == 200, r.text
    items = r.json()["items"]
    assert len(items) == 3
    # latest first
    assert items[0]["description"] == "tx4"
    assert items[0]["category"]["name"] == "Food & Dining"
    assert items[0]["type"] == "EXPENSE"

    # max limit enforced
    r2 = client.get(f"{DASHBOARD_URL}/recent-transactions", headers=headers,
                    params={"limit": 100})
    assert r2.status_code == 422


def test_recent_transactions_filters_by_date_range(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    cats = get_categories(client, headers)
    food = next(c for c in cats if c['name'] == 'Food & Dining')

    create_tx(client, headers, category_id=food['id'], tx_type='EXPENSE',
              amount='10.00', currency='INR', transaction_date='2026-11-20',
              description='November expense')
    create_tx(client, headers, category_id=food['id'], tx_type='EXPENSE',
              amount='20.00', currency='INR', transaction_date='2026-12-10',
              description='December expense')
    create_tx(client, headers, category_id=food['id'], tx_type='EXPENSE',
              amount='30.00', currency='INR', transaction_date='2026-01-05',
              description='January expense')

    r = client.get(f"{DASHBOARD_URL}/recent-transactions", headers=headers,
                   params={"start_date": "2026-12-01", "end_date": "2026-12-31", "limit": 50})
    assert r.status_code == 200, r.text
    items = r.json()["items"]
    assert [i["description"] for i in items] == ["December expense"]
    assert all(i["transaction_date"] == "2026-12-10" for i in items)

    # Reversed range is rejected
    r2 = client.get(f"{DASHBOARD_URL}/recent-transactions", headers=headers,
                    params={"start_date": "2026-12-31", "end_date": "2026-12-01"})
    assert r2.status_code == 422

    # No dates still returns everything, latest first
    r3 = client.get(f"{DASHBOARD_URL}/recent-transactions", headers=headers, params={"limit": 50})
    assert r3.status_code == 200, r3.text
    assert [
        i["description"] for i in r3.json()["items"]
    ] == ["December expense", "November expense", "January expense"]


def test_budget_overview_calculations(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    cats = get_categories(client, headers)
    food = next(c for c in cats if c["name"] == "Food & Dining")
    travel = next(c for c in cats if c["name"] == "Travel")

    create_budget(client, headers, category_id=food["id"], amount_limit="1000.00", currency="INR")
    create_budget(client, headers, category_id=travel["id"], amount_limit="500.00", currency="USD")

    create_tx(client, headers, category_id=food["id"], tx_type="EXPENSE",
              amount="850.00", currency="INR", transaction_date="2026-12-15")
    create_tx(client, headers, category_id=travel["id"], tx_type="EXPENSE",
              amount="625.00", currency="USD", transaction_date="2026-12-20")

    r = client.get(f"{DASHBOARD_URL}/budget-overview", headers=headers,
                   params={"month": 12, "year": 2026})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["month"] == 12
    assert body["year"] == 2026
    assert body["near_limit_count"] >= 1
    assert body["over_budget_count"] >= 1
    assert len(body["items"]) == 2
    assert len(body["summaries"]) == 2


def test_cross_user_isolation(client: TestClient) -> None:
    register(client, email="alice@example.com")
    register(client, email="bob@example.com", name="Bob Singh")
    alice_headers = auth_headers(client, email="alice@example.com")
    bob_headers = auth_headers(client, email="bob@example.com")

    cats = get_categories(client, alice_headers)
    food = next(c for c in cats if c["name"] == "Food & Dining")
    create_tx(client, alice_headers, category_id=food["id"], tx_type="EXPENSE",
              amount="100.00", currency="INR", transaction_date="2026-12-15")

    # Bob should see no data
    r = client.get(f"{DASHBOARD_URL}/overview", headers=bob_headers,
                   params={"start_date": "2026-12-01", "end_date": "2026-12-31"})
    assert r.status_code == 200
    assert r.json()["totals"] == []

    r2 = client.get(f"{DASHBOARD_URL}/recent-transactions", headers=bob_headers)
    assert r2.status_code == 200
    assert r2.json()["items"] == []
