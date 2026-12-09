"""Add lab triage, oncology screening, home remedies, and supplement support fields

Revision ID: 0002_lab_triage_and_support
Revises: 0001_clinical_platform
Create Date: 2026-12-09
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision: str = "0002_lab_triage_and_support"
down_revision: Union[str, None] = "0001_clinical_platform"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _ensure_column(table_name: str, column: sa.Column) -> None:
    bind = op.get_bind()
    insp = inspect(bind)
    existing_cols = {c["name"] for c in insp.get_columns(table_name)}
    if column.name not in existing_cols:
        op.add_column(table_name, column)


def upgrade() -> None:
    _ensure_column("lab_reports", sa.Column("report_category", sa.String(), server_default="GENERAL_LAB", nullable=True))
    _ensure_column("lab_reports", sa.Column("triage_level", sa.String(), server_default="ROUTINE_WELLNESS", nullable=True))
    _ensure_column("lab_reports", sa.Column("doctor_visit_required", sa.Boolean(), server_default=sa.false(), nullable=True))
    _ensure_column("lab_reports", sa.Column("doctor_recommendation", sa.Text(), nullable=True))
    _ensure_column("lab_reports", sa.Column("home_remedies_json", sa.Text(), nullable=True))
    _ensure_column("lab_reports", sa.Column("company_supplements_json", sa.Text(), nullable=True))
    _ensure_column("lab_reports", sa.Column("pharmacy_options_json", sa.Text(), nullable=True))


def downgrade() -> None:
    pass
