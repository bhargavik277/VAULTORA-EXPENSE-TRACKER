"""create categories table

Revision ID: 7c5bf1620e85
Revises: 447a4e71d8b4
Create Date: 2026-12-26 10:24:50.349524

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '7c5bf1620e85'
down_revision: Union[str, Sequence[str], None] = '447a4e71d8b4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

DEFAULT_EXPENSE_CATEGORIES: tuple[str, ...] = (
    'Food & Dining',
    'Transportation',
    'Shopping',
    'Bills & Utilities',
    'Housing',
    'Healthcare',
    'Education',
    'Entertainment',
    'Travel',
    'Personal Care',
    'Other',
)

DEFAULT_INCOME_CATEGORIES: tuple[str, ...] = (
    'Salary',
    'Freelance',
    'Business',
    'Investments',
    'Gifts',
    'Other Income',
)


def _default_category_values() -> list[tuple[str, str]]:
    return [(name, 'EXPENSE') for name in DEFAULT_EXPENSE_CATEGORIES] + [
        (name, 'INCOME') for name in DEFAULT_INCOME_CATEGORIES
    ]


def backfill_default_categories(connection: sa.Connection) -> None:
    """Give every existing user the default categories, skipping duplicates."""
    rows = _default_category_values()
    values_sql = ', '.join(
        f'(:name_{index}, :type_{index})' for index in range(len(rows))
    )
    params: dict[str, str] = {}
    for index, (name, category_type) in enumerate(rows):
        params[f'name_{index}'] = name
        params[f'type_{index}'] = category_type

    statement = sa.text(
        f"""
        INSERT INTO categories (user_id, name, type, is_default)
        SELECT u.id, d.name, d.type, TRUE
        FROM users u
        CROSS JOIN (VALUES {values_sql}) AS d(name, type)
        WHERE NOT EXISTS (
            SELECT 1 FROM categories c
            WHERE c.user_id = u.id
              AND c.type = d.type
              AND lower(c.name) = lower(d.name)
        )
        """
    )
    connection.execute(statement, params)


def upgrade() -> None:
    """Upgrade schema and seed default categories for existing users."""
    op.create_table(
        'categories',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=60), nullable=False),
        sa.Column('type', sa.String(length=10), nullable=False),
        sa.Column(
            'is_default',
            sa.Boolean(),
            server_default=sa.text('false'),
            nullable=False,
        ),
        sa.Column(
            'created_at',
            sa.DateTime(timezone=True),
            server_default=sa.text('now()'),
            nullable=False,
        ),
        sa.Column(
            'updated_at',
            sa.DateTime(timezone=True),
            server_default=sa.text('now()'),
            nullable=False,
        ),
        sa.CheckConstraint(
            "type IN ('EXPENSE', 'INCOME')",
            name='ck_categories_type',
        ),
        sa.ForeignKeyConstraint(
            ['user_id'],
            ['users.id'],
            name='fk_categories_user_id_users',
            ondelete='CASCADE',
        ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(
        'ix_categories_user_id', 'categories', ['user_id'], unique=False
    )
    op.create_index(
        'ix_categories_user_type', 'categories', ['user_id', 'type'], unique=False
    )
    op.create_index(
        'uq_categories_user_type_name_lower',
        'categories',
        ['user_id', 'type', sa.literal_column('lower(name)')],
        unique=True,
    )
    backfill_default_categories(op.get_bind())


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(
        'uq_categories_user_type_name_lower', table_name='categories'
    )
    op.drop_index('ix_categories_user_type', table_name='categories')
    op.drop_index('ix_categories_user_id', table_name='categories')
    op.drop_table('categories')
