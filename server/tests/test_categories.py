import importlib.util
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.category import Category
from app.models.user import User
from app.services import category_service

REGISTER_URL = "/api/v1/auth/register"
LOGIN_URL = "/api/v1/auth/login"
CATEGORIES_URL = "/api/v1/categories"

DEFAULT_EXPENSE = [
    "Food & Dining",
    "Transportation",
    "Shopping",
    "Bills & Utilities",
    "Housing",
    "Healthcare",
    "Education",
    "Entertainment",
    "Travel",
    "Personal Care",
    "Other",
]
DEFAULT_INCOME = [
    "Salary",
    "Freelance",
    "Business",
    "Investments",
    "Gifts",
    "Other Income",
]
TOTAL_DEFAULTS = len(DEFAULT_EXPENSE) + len(DEFAULT_INCOME)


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


def list_categories(
    client: TestClient, headers: dict[str, str], **params: str
) -> list[dict[str, Any]]:
    response = client.get(CATEGORIES_URL, headers=headers, params=params)
    assert response.status_code == 200, response.text
    return response.json()


def create_custom(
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


def make_existing_user(
    db: Session,
    email: str = "existing@example.com",
    name: str = "Existing User",
) -> User:
    user = User(name=name, email=email, password_hash=hash_password("StrongPass123"))
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def load_categories_migration():
    versions_dir = Path(__file__).resolve().parents[1] / "migrations" / "versions"
    matches = sorted(versions_dir.glob("*_create_categories_table.py"))
    assert len(matches) == 1
    spec = importlib.util.spec_from_file_location(
        "create_categories_migration", matches[0]
    )
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_register_creates_default_categories_for_new_user(
    client: TestClient,
) -> None:
    user = register(client)
    headers = auth_headers(client)

    categories = list_categories(client, headers)

    assert len(categories) == TOTAL_DEFAULTS
    assert all(item["is_default"] is True for item in categories)
    assert all(item["user_id"] == user["id"] for item in categories)
    expense_names = [c["name"] for c in categories if c["type"] == "EXPENSE"]
    income_names = [c["name"] for c in categories if c["type"] == "INCOME"]
    assert expense_names == DEFAULT_EXPENSE
    assert income_names == DEFAULT_INCOME


def test_default_categories_are_user_owned_and_separate(
    client: TestClient,
) -> None:
    alice = register(client, email="alice@example.com", name="Alice Kumar")
    bob = register(client, email="bob@example.com", name="Bob Singh")
    alice_headers = auth_headers(client, email="alice@example.com")
    bob_headers = auth_headers(client, email="bob@example.com")

    alice_categories = list_categories(client, alice_headers)
    bob_categories = list_categories(client, bob_headers)

    assert {c["user_id"] for c in alice_categories} == {alice["id"]}
    assert {c["user_id"] for c in bob_categories} == {bob["id"]}
    assert alice["id"] != bob["id"]
    assert len(alice_categories) == TOTAL_DEFAULTS
    assert len(bob_categories) == TOTAL_DEFAULTS
    assert {c["id"] for c in alice_categories}.isdisjoint(
        {c["id"] for c in bob_categories}
    )


def test_login_does_not_duplicate_default_categories(
    client: TestClient, db_session: Session
) -> None:
    user = register(client)
    auth_headers(client)
    auth_headers(client)

    total = db_session.scalar(
        select(func.count()).select_from(Category).where(Category.user_id == user["id"])
    )
    assert total == TOTAL_DEFAULTS


def test_existing_user_receives_defaults_via_service_without_duplicates(
    client: TestClient, db_session: Session
) -> None:
    user = make_existing_user(db_session)
    assert (
        db_session.scalar(
            select(func.count())
            .select_from(Category)
            .where(Category.user_id == user.id)
        )
        == 0
    )

    created = category_service.ensure_default_categories(db_session, user.id)
    db_session.commit()

    assert len(created) == TOTAL_DEFAULTS
    first_count = db_session.scalar(
        select(func.count()).select_from(Category).where(Category.user_id == user.id)
    )
    assert first_count == TOTAL_DEFAULTS

    again = category_service.ensure_default_categories(db_session, user.id)
    db_session.commit()

    assert again == []
    second_count = db_session.scalar(
        select(func.count()).select_from(Category).where(Category.user_id == user.id)
    )
    assert second_count == TOTAL_DEFAULTS

    # A new login does not seed again either.
    headers = auth_headers(client, email="existing@example.com")
    accounts = list_categories(client, headers)
    assert len(accounts) == TOTAL_DEFAULTS


def test_seeding_skips_existing_names_without_creating_duplicates(
    db_session: Session,
) -> None:
    user = make_existing_user(db_session)
    custom_salary = Category(
        user_id=user.id, name="salary", type="INCOME", is_default=False
    )
    db_session.add(custom_salary)
    db_session.commit()

    created = category_service.ensure_default_categories(db_session, user.id)
    db_session.commit()

    assert len(created) == TOTAL_DEFAULTS - 1
    categories = db_session.scalars(
        select(Category).where(Category.user_id == user.id)
    ).all()
    assert len(categories) == TOTAL_DEFAULTS
    salary_rows = [c for c in categories if c.name.lower() == "salary"]
    assert len(salary_rows) == 1
    assert salary_rows[0].is_default is False
    assert {c.name for c in categories if c.is_default} == (
        set(DEFAULT_EXPENSE) | (set(DEFAULT_INCOME) - {"Salary"})
    )


def test_migration_backfill_seeds_existing_users_and_is_repeatable(
    db_session: Session,
) -> None:
    user = make_existing_user(db_session)
    module = load_categories_migration()

    module.backfill_default_categories(db_session.connection())
    db_session.commit()

    categories = db_session.scalars(
        select(Category).where(Category.user_id == user.id)
    ).all()
    assert len(categories) == TOTAL_DEFAULTS
    assert all(category.is_default for category in categories)

    module.backfill_default_categories(db_session.connection())
    db_session.commit()

    count = db_session.scalar(
        select(func.count()).select_from(Category).where(Category.user_id == user.id)
    )
    assert count == TOTAL_DEFAULTS


def test_migration_backfill_skips_existing_category_names(
    db_session: Session,
) -> None:
    user = make_existing_user(db_session)
    db_session.add(
        Category(user_id=user.id, name="food & dining", type="EXPENSE", is_default=False)
    )
    db_session.commit()

    module = load_categories_migration()
    module.backfill_default_categories(db_session.connection())
    db_session.commit()

    categories = db_session.scalars(
        select(Category).where(Category.user_id == user.id)
    ).all()
    assert len(categories) == TOTAL_DEFAULTS
    food_rows = [c for c in categories if c.name.lower() == "food & dining"]
    assert len(food_rows) == 1
    assert food_rows[0].is_default is False


def test_filter_categories_by_type(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)

    expense = list_categories(client, headers, type="EXPENSE")
    income = list_categories(client, headers, type="INCOME")

    assert len(expense) == len(DEFAULT_EXPENSE)
    assert {c["type"] for c in expense} == {"EXPENSE"}
    assert len(income) == len(DEFAULT_INCOME)
    assert {c["type"] for c in income} == {"INCOME"}

    invalid = client.get(CATEGORIES_URL, headers=headers, params={"type": "TRANSFER"})
    assert invalid.status_code == 422


def test_create_list_and_get_custom_category(client: TestClient) -> None:
    user = register(client)
    headers = auth_headers(client)

    created = create_custom(client, headers, name="  Coffee   Shops ", category_type="EXPENSE")

    assert set(created.keys()) == {
        "id",
        "user_id",
        "name",
        "type",
        "is_default",
        "created_at",
        "updated_at",
    }
    assert created["name"] == "Coffee Shops"
    assert created["type"] == "EXPENSE"
    assert created["is_default"] is False
    assert created["user_id"] == user["id"]

    fetched = client.get(f"{CATEGORIES_URL}/{created['id']}", headers=headers)
    assert fetched.status_code == 200
    assert fetched.json() == created

    listed = list_categories(client, headers)
    assert created["id"] in {c["id"] for c in listed}
    assert len(listed) == TOTAL_DEFAULTS + 1
    # Defaults are listed before custom categories.
    assert listed[-1]["id"] == created["id"]


def test_duplicate_category_is_rejected_case_insensitively(
    client: TestClient,
) -> None:
    register(client)
    headers = auth_headers(client)
    create_custom(client, headers, name="Coffee", category_type="EXPENSE")

    duplicate = client.post(
        CATEGORIES_URL, headers=headers, json={"name": " coffee ", "type": "EXPENSE"}
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["detail"] == (
        "A category with this name already exists for this type"
    )

    duplicate_default = client.post(
        CATEGORIES_URL, headers=headers, json={"name": "food & dining", "type": "EXPENSE"}
    )
    assert duplicate_default.status_code == 409

    other_type = client.post(
        CATEGORIES_URL, headers=headers, json={"name": "Coffee", "type": "INCOME"}
    )
    assert other_type.status_code == 201
    assert other_type.json()["type"] == "INCOME"


def test_create_category_ignores_user_id_from_client(client: TestClient) -> None:
    register(client, email="alice@example.com", name="Alice Kumar")
    bob = register(client, email="bob@example.com", name="Bob Singh")
    headers = auth_headers(client, email="alice@example.com")

    supplied = client.post(
        CATEGORIES_URL,
        headers=headers,
        json={"name": "Coffee", "type": "EXPENSE", "user_id": bob["id"]},
    )
    assert supplied.status_code == 422

    own = create_custom(client, headers, name="Tea", category_type="EXPENSE")
    assert own["user_id"] != bob["id"]

    bob_categories = list_categories(
        client, auth_headers(client, email="bob@example.com")
    )
    assert "Tea" not in {c["name"] for c in bob_categories}


def test_invalid_category_payloads_are_rejected(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    custom = create_custom(client, headers)

    cases = [
        {"name": "   ", "type": "EXPENSE"},
        {"name": "x" * 61, "type": "EXPENSE"},
        {"name": "Travel", "type": "TRANSFER"},
        {"name": "Travel", "type": "expense"},
        {"name": "Travel"},
        {"type": "EXPENSE"},
        {"name": 123, "type": "EXPENSE"},
    ]
    for payload in cases:
        response = client.post(CATEGORIES_URL, headers=headers, json=payload)
        assert response.status_code == 422, payload

    for payload in [
        {"type": "TRANSFER"},
        {"name": "   "},
        {"name": "x" * 61},
        {},
    ]:
        response = client.patch(
            f"{CATEGORIES_URL}/{custom['id']}", headers=headers, json=payload
        )
        assert response.status_code == 422, payload


def test_update_custom_category(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)
    custom = create_custom(client, headers, name="Coffee", category_type="EXPENSE")
    create_custom(client, headers, name="Snacks", category_type="EXPENSE")

    renamed = client.patch(
        f"{CATEGORIES_URL}/{custom['id']}",
        headers=headers,
        json={"name": "  Cafes  "},
    )
    assert renamed.status_code == 200
    assert renamed.json()["name"] == "Cafes"
    assert renamed.json()["type"] == "EXPENSE"

    retyped = client.patch(
        f"{CATEGORIES_URL}/{custom['id']}",
        headers=headers,
        json={"type": "INCOME"},
    )
    assert retyped.status_code == 200
    assert retyped.json()["type"] == "INCOME"

    duplicate = client.patch(
        f"{CATEGORIES_URL}/{custom['id']}",
        headers=headers,
        json={"name": "snacks", "type": "EXPENSE"},
    )
    assert duplicate.status_code == 409

    same_name = client.patch(
        f"{CATEGORIES_URL}/{custom['id']}",
        headers=headers,
        json={"name": "Cafes"},
    )
    assert same_name.status_code == 200


def test_delete_custom_category(client: TestClient, db_session: Session) -> None:
    register(client)
    headers = auth_headers(client)
    custom = create_custom(client, headers)

    deleted = client.delete(f"{CATEGORIES_URL}/{custom['id']}", headers=headers)
    assert deleted.status_code == 204
    assert deleted.content == b""

    fetched = client.get(f"{CATEGORIES_URL}/{custom['id']}", headers=headers)
    assert fetched.status_code == 404
    assert fetched.json()["detail"] == "Category not found"

    listed = list_categories(client, headers)
    assert custom["id"] not in {c["id"] for c in listed}
    assert db_session.get(Category, custom["id"]) is None


def test_default_categories_are_protected_from_delete_and_update(
    client: TestClient, db_session: Session
) -> None:
    user = register(client)
    headers = auth_headers(client)
    default = list_categories(client, headers)[0]

    deleted = client.delete(f"{CATEGORIES_URL}/{default['id']}", headers=headers)
    assert deleted.status_code == 403
    assert deleted.json()["detail"] == "Default categories cannot be deleted"

    updated = client.patch(
        f"{CATEGORIES_URL}/{default['id']}",
        headers=headers,
        json={"name": "Renamed Default"},
    )
    assert updated.status_code == 403
    assert updated.json()["detail"] == "Default categories cannot be modified"

    still_there = client.get(f"{CATEGORIES_URL}/{default['id']}", headers=headers)
    assert still_there.status_code == 200
    assert still_there.json()["name"] == default["name"]

    count = db_session.scalar(
        select(func.count()).select_from(Category).where(Category.user_id == user["id"])
    )
    assert count == TOTAL_DEFAULTS


def test_cross_user_category_access_is_rejected(client: TestClient) -> None:
    register(client, email="alice@example.com", name="Alice Kumar")
    register(client, email="bob@example.com", name="Bob Singh")
    alice_headers = auth_headers(client, email="alice@example.com")
    bob_headers = auth_headers(client, email="bob@example.com")

    alice_custom = create_custom(client, alice_headers, name="Alice Only")
    alice_default = list_categories(client, alice_headers)[0]

    for category_id in (alice_custom["id"], alice_default["id"]):
        get_response = client.get(
            f"{CATEGORIES_URL}/{category_id}", headers=bob_headers
        )
        assert get_response.status_code == 404
        patch_response = client.patch(
            f"{CATEGORIES_URL}/{category_id}",
            headers=bob_headers,
            json={"name": "Stolen"},
        )
        assert patch_response.status_code == 404
        delete_response = client.delete(
            f"{CATEGORIES_URL}/{category_id}", headers=bob_headers
        )
        assert delete_response.status_code == 404

    bob_names = {c["name"] for c in list_categories(client, bob_headers)}
    assert "Alice Only" not in bob_names

    unchanged = client.get(
        f"{CATEGORIES_URL}/{alice_custom['id']}", headers=alice_headers
    )
    assert unchanged.status_code == 200
    assert unchanged.json()["name"] == "Alice Only"


def test_unknown_category_returns_404(client: TestClient) -> None:
    register(client)
    headers = auth_headers(client)

    assert client.get(f"{CATEGORIES_URL}/999999", headers=headers).status_code == 404
    assert (
        client.patch(
            f"{CATEGORIES_URL}/999999", headers=headers, json={"name": "X"}
        ).status_code
        == 404
    )
    assert client.delete(f"{CATEGORIES_URL}/999999", headers=headers).status_code == 404


def test_category_endpoints_require_authentication(client: TestClient) -> None:
    assert client.get(CATEGORIES_URL).status_code == 401
    assert (
        client.post(CATEGORIES_URL, json={"name": "Coffee", "type": "EXPENSE"}).status_code
        == 401
    )
    assert client.get(f"{CATEGORIES_URL}/1").status_code == 401
    assert (
        client.patch(f"{CATEGORIES_URL}/1", json={"name": "Coffee"}).status_code == 401
    )
    assert client.delete(f"{CATEGORIES_URL}/1").status_code == 401
