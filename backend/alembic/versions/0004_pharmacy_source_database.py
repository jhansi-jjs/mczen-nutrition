"""Add source_database column to pharmacy_products

Revision ID: 0004_pharmacy_source_database
Revises: 0003_pharmacy_and_exercises
Create Date: 2026-12-25
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision: str = "0004_pharmacy_source_database"
down_revision: Union[str, None] = "0003_pharmacy_and_exercises"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _ensure_column(table_name: str, column: sa.Column) -> None:
    bind = op.get_bind()
    insp = inspect(bind)
    existing_cols = {c["name"] for c in insp.get_columns(table_name)}
    if column.name not in existing_cols:
        op.add_column(table_name, column)


def upgrade() -> None:
    _ensure_column("pharmacy_products", sa.Column("source_database", sa.String(), nullable=True))


def downgrade() -> None:
    pass
