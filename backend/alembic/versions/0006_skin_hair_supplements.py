"""Add Skin, Hair, Dermocosmetic, and Oral Supplement models & patient skin/hair/supplement fields

Revision ID: 0006_skin_hair_supplements
Revises: 0005_portals_foods_safety_rules
Create Date: 2026-12-27
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect
from database import Base
import models  # noqa: F401

revision: str = "0006_skin_hair_supplements"
down_revision: Union[str, None] = "0005_portals_foods_safety_rules"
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

    _ensure_column("patient_profiles", sa.Column("skin_type", sa.String(), nullable=True))
    _ensure_column("patient_profiles", sa.Column("skin_concerns", sa.Text(), nullable=True))
    _ensure_column("patient_profiles", sa.Column("hair_scalp_concerns", sa.Text(), nullable=True))
    _ensure_column("patient_profiles", sa.Column("current_supplements", sa.Text(), nullable=True))

    _ensure_column("care_plans", sa.Column("skin_hair_routine_json", sa.Text(), nullable=True))


def downgrade() -> None:
    pass
