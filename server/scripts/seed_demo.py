"""Seed a realistic, idempotent demo account in vaultora_dev_db.

Run from the server directory:

    VAULTORA_DEMO_PASSWORD='...' python scripts/seed_demo.py

The demo password is read from the VAULTORA_DEMO_PASSWORD environment
variable. The script never touches existing users or their records. It only creates or
reuses the dedicated demo user and associates demo data with that user.
"""

from __future__ import annotations

import os
import sys
from datetime import date
from decimal import Decimal

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.models.budget import Budget
from app.models.category import Category, CategoryType
from app.models.transaction import Transaction
from app.models.user import User
from app.services.auth_service import register_user
from app.services.category_service import ensure_default_categories

DEMO_EMAIL = "demo@vaultora.local"
DEMO_NAME = "Vaultora Demo"


def get_demo_password() -> str:
    password = os.environ.get("VAULTORA_DEMO_PASSWORD", "").strip()
    if not password:
        raise SystemExit(
            "VAULTORA_DEMO_PASSWORD is not set or is empty. "
            "Set it to a strong password before running this script, e.g. "
            "VAULTORA_DEMO_PASSWORD='...' python scripts/seed_demo.py"
        )
    return password


def get_or_create_demo_user(db: Session, password: str) -> User:
    user = db.scalar(select(User).where(User.email == DEMO_EMAIL))
    if user is not None:
        return user

    # register_user hashes the password with Argon2 and creates default
    # categories for the new user.
    user = register_user(db, name=DEMO_NAME, email=DEMO_EMAIL, password=password)
    return user


def category_id(db: Session, user_id: int, name: str, category_type: CategoryType) -> int:
    category = db.scalar(
        select(Category).where(
            Category.user_id == user_id,
            Category.type == category_type.value,
            Category.name == name,
        )
    )
    if category is None:
        raise RuntimeError(f"Missing demo category: {name} ({category_type.value})")
    return category.id


def seed_transactions(db: Session, user_id: int) -> int:
    existing_count = db.scalar(
        select(func.count())
        .select_from(Transaction)
        .where(Transaction.user_id == user_id)
    )
    if existing_count:
        return 0

    expense = CategoryType.EXPENSE
    income = CategoryType.INCOME

    rows: list[tuple[str, str, str, str, str, str]] = [
        # date, type, category, amount, currency, description
        ("2026-07-01", "INCOME", "Salary", "95000.00", "INR", "Monthly salary"),
        ("2026-07-03", "EXPENSE", "Housing", "22000.00", "INR", "Monthly rent"),
        ("2026-07-05", "EXPENSE", "Food & Dining", "1850.50", "INR", "Weekly groceries"),
        ("2026-07-08", "EXPENSE", "Transportation", "620.00", "INR", "Metro and cab fares"),
        ("2026-07-15", "EXPENSE", "Shopping", "3499.00", "INR", "Clothing purchase"),
        ("2026-07-20", "INCOME", "Freelance", "18000.00", "INR", "Website project payment"),
        ("2026-07-22", "EXPENSE", "Transportation", "2100.00", "INR", "Fuel refill"),
        ("2026-08-01", "INCOME", "Salary", "95000.00", "INR", "Monthly salary"),
        ("2026-08-03", "EXPENSE", "Housing", "22000.00", "INR", "Monthly rent"),
        ("2026-08-06", "EXPENSE", "Food & Dining", "2100.75", "INR", "Weekly groceries"),
        ("2026-08-17", "EXPENSE", "Entertainment", "1499.00", "INR", "Movie and dining out"),
        ("2026-08-20", "INCOME", "Freelance", "12000.00", "INR", "Logo design payment"),
        ("2026-08-23", "EXPENSE", "Bills & Utilities", "2780.00", "INR", "Mobile and broadband"),
        ("2026-09-01", "INCOME", "Salary", "95000.00", "INR", "Monthly salary"),
        ("2026-09-02", "EXPENSE", "Housing", "22000.00", "INR", "Monthly rent"),
        ("2026-09-05", "EXPENSE", "Food & Dining", "1980.25", "INR", "Weekly groceries"),
        ("2026-09-09", "EXPENSE", "Transportation", "810.00", "INR", "Cab and auto fares"),
        ("2026-09-15", "EXPENSE", "Shopping", "2799.00", "INR", "Home essentials"),
        ("2026-09-21", "INCOME", "Investments", "3500.00", "INR", "Dividend income"),
        ("2026-09-24", "EXPENSE", "Healthcare", "1650.00", "INR", "Lab tests"),
        ("2026-10-01", "INCOME", "Salary", "95000.00", "INR", "Monthly salary"),
        ("2026-10-03", "EXPENSE", "Housing", "22000.00", "INR", "Monthly rent"),
        ("2026-10-06", "EXPENSE", "Food & Dining", "2320.50", "INR", "Weekly groceries"),
        ("2026-10-09", "EXPENSE", "Transportation", "950.00", "INR", "Fuel refill"),
        ("2026-10-12", "EXPENSE", "Shopping", "5299.00", "INR", "Festival shopping"),
        ("2026-10-15", "EXPENSE", "Entertainment", "1799.00", "INR", "Festival outing"),
        ("2026-10-18", "INCOME", "Freelance", "25000.00", "INR", "Mobile app project"),
        ("2026-10-22", "EXPENSE", "Bills & Utilities", "2900.00", "INR", "Electricity and gas"),
        ("2026-11-01", "INCOME", "Salary", "95000.00", "INR", "Monthly salary"),
        ("2026-11-03", "EXPENSE", "Housing", "22000.00", "INR", "Monthly rent"),
        ("2026-11-06", "EXPENSE", "Food & Dining", "2050.00", "INR", "Weekly groceries"),
        ("2026-11-10", "EXPENSE", "Transportation", "880.00", "INR", "Cab fares"),
        ("2026-11-16", "EXPENSE", "Shopping", "3199.00", "INR", "Winter clothing"),
        ("2026-11-23", "INCOME", "Business", "7000.00", "INR", "Side business income"),
        ("2026-11-27", "EXPENSE", "Bills & Utilities", "2850.00", "INR", "Internet/electricity"),
        ("2026-12-01", "INCOME", "Salary", "95000.00", "INR", "Monthly salary"),
        ("2026-12-03", "EXPENSE", "Housing", "22000.00", "INR", "Monthly rent"),
        ("2026-12-05", "EXPENSE", "Food & Dining", "2450.00", "INR", "Weekly groceries"),
        ("2026-12-08", "EXPENSE", "Transportation", "920.00", "INR", "Fuel and metro"),
        ("2026-12-12", "EXPENSE", "Shopping", "4199.00", "INR", "Gift shopping"),
        ("2026-12-15", "EXPENSE", "Entertainment", "1599.00", "INR", "Holiday movie night"),
        ("2026-12-18", "INCOME", "Freelance", "15000.00", "INR", "Design retainer"),
        ("2026-12-20", "EXPENSE", "Bills & Utilities", "3000.00", "INR", "Year-end bills"),
        ("2026-12-24", "EXPENSE", "Travel", "12000.00", "INR", "Holiday travel"),
        # USD transactions
        ("2026-07-14", "INCOME", "Freelance", "450.00", "USD", "Overseas client payment"),
        ("2026-08-12", "EXPENSE", "Shopping", "89.99", "USD", "Online subscription"),
        ("2026-09-10", "EXPENSE", "Entertainment", "14.99", "USD", "Streaming service"),
        ("2026-10-08", "EXPENSE", "Shopping", "129.00", "USD", "Software license"),
        ("2026-11-05", "INCOME", "Freelance", "600.00", "USD", "Consulting payment"),
        ("2026-12-07", "EXPENSE", "Shopping", "75.50", "USD", "Gifts and accessories"),
    ]

    for transaction_date, tx_type, category_name, amount, currency, description in rows:
        category_type = income if tx_type == "INCOME" else expense
        db.add(
            Transaction(
                user_id=user_id,
                category_id=category_id(db, user_id, category_name, category_type),
                type=tx_type,
                amount=Decimal(amount),
                currency=currency,
                description=description,
                transaction_date=date.fromisoformat(transaction_date),
            )
        )
    db.commit()
    return len(rows)


def seed_budgets(db: Session, user_id: int) -> int:
    existing_count = db.scalar(
        select(func.count())
        .select_from(Budget)
        .where(Budget.user_id == user_id)
    )
    if existing_count:
        return 0

    budgets = [
        ("Housing", "INR", "25000.00", 12, 2026),
        ("Food & Dining", "INR", "8000.00", 12, 2026),
        ("Transportation", "INR", "3000.00", 12, 2026),
        ("Shopping", "INR", "6000.00", 12, 2026),
        ("Bills & Utilities", "INR", "4000.00", 12, 2026),
        ("Healthcare", "INR", "3000.00", 12, 2026),
        ("Entertainment", "INR", "2500.00", 12, 2026),
        ("Shopping", "USD", "150.00", 12, 2026),
    ]

    for category_name, currency, amount, month, year in budgets:
        db.add(
            Budget(
                user_id=user_id,
                category_id=category_id(db, user_id, category_name, CategoryType.EXPENSE),
                amount_limit=Decimal(amount),
                currency=currency,
                month=month,
                year=year,
            )
        )
    db.commit()
    return len(budgets)


def main() -> None:
    demo_password = get_demo_password()
    db = SessionLocal()
    try:
        before_users = db.scalar(select(func.count()).select_from(User))
        before_categories = db.scalar(
            select(func.count()).select_from(Category)
        )
        before_transactions = db.scalar(
            select(func.count()).select_from(Transaction)
        )
        before_budgets = db.scalar(select(func.count()).select_from(Budget))

        user = get_or_create_demo_user(db, demo_password)
        ensure_default_categories(db, user.id)
        db.commit()

        transaction_count = seed_transactions(db, user.id)
        budget_count = seed_budgets(db, user.id)

        after_users = db.scalar(select(func.count()).select_from(User))
        after_categories = db.scalar(
            select(func.count()).select_from(Category)
        )
        after_transactions = db.scalar(
            select(func.count()).select_from(Transaction)
        )
        after_budgets = db.scalar(select(func.count()).select_from(Budget))

        print(f"Demo user id: {user.id}")
        demo_category_count = db.scalar(
            select(func.count()).select_from(Category).where(Category.user_id == user.id)
        )
        print(f"Demo categories: {demo_category_count}")
        print(f"Inserted transactions: {transaction_count}")
        print(f"Inserted budgets: {budget_count}")
        print("Row counts before -> after:")
        print(f"  users: {before_users} -> {after_users}")
        print(f"  categories: {before_categories} -> {after_categories}")
        print(f"  transactions: {before_transactions} -> {after_transactions}")
        print(f"  budgets: {before_budgets} -> {after_budgets}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
