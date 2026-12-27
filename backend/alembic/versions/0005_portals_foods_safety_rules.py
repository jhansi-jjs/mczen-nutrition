"""Add 3-portal roles (SPECIALIST), FoodItem KB, SafetyRule table, and CarePlan workflows

Revision ID: 0005_portals_foods_safety_rules
Revises: 0004_pharmacy_source_database
Create Date: 2026-12-27
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect
from database import Base
import models  # noqa: F401

revision: str = "0005_portals_foods_safety_rules"
down_revision: Union[str, None] = "0004_pharmacy_source_database"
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
    if bind.dialect.name == "postgresql":
        op.execute("ALTER TYPE userrole ADD VALUE IF NOT EXISTS 'SPECIALIST';")

    Base.metadata.create_all(bind=bind)

    _ensure_column("pharmacy_products", sa.Column("dosage_form", sa.String(), nullable=True))
    _ensure_column("pharmacy_products", sa.Column("ayurvedic_classification", sa.String(), nullable=True))
    _ensure_column("pharmacy_products", sa.Column("dosha_effect", sa.String(), nullable=True))
    _ensure_column("pharmacy_products", sa.Column("target_biomarkers", sa.Text(), nullable=True))

    _ensure_column("care_plans", sa.Column("specialist_notes", sa.Text(), nullable=True))
    _ensure_column("care_plans", sa.Column("doctor_review_notes", sa.Text(), nullable=True))
    _ensure_column("care_plans", sa.Column("seasonal_regimen", sa.Text(), nullable=True))
    _ensure_column("care_plans", sa.Column("progress_json", sa.Text(), nullable=True))


def downgrade() -> None:
    pass
