"""Add pharmacy_products table, product description/why_to_use, exercises, and daily regimen

Revision ID: 0003_pharmacy_and_exercises
Revises: 0002_lab_triage_and_support
Create Date: 2026-12-09
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect
from database import Base
import models  # noqa: F401

revision: str = "0003_pharmacy_and_exercises"
down_revision: Union[str, None] = "0002_lab_triage_and_support"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _ensure_column(table_name: str, column: sa.Column) -> None:
    bind = op.get_bind()
    insp = inspect(bind)
    existing_cols = {c["name"] for c in insp.get_columns(table_name)}
    if column.name not in existing_cols:
        op.add_column(table_name, column)


def upgrade() -> None:
    bind = op.get_bind()
    Base.metadata.create_all(bind=bind)

    _ensure_column("products", sa.Column("description", sa.Text(), nullable=True))
    _ensure_column("products", sa.Column("why_to_use", sa.Text(), nullable=True))

    _ensure_column("lab_reports", sa.Column("treat_at_home_safe", sa.Boolean(), server_default=sa.true(), nullable=True))
    _ensure_column("lab_reports", sa.Column("recommended_exercises_json", sa.Text(), nullable=True))
    _ensure_column("lab_reports", sa.Column("daily_regimen_json", sa.Text(), nullable=True))

    _ensure_column("care_plans", sa.Column("pharmacy_regimen_json", sa.Text(), nullable=True))
    _ensure_column("care_plans", sa.Column("recommended_exercises_json", sa.Text(), nullable=True))


def downgrade() -> None:
    pass
