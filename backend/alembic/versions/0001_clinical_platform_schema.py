"""Initial McZEN AI clinical platform schema

Revision ID: 0001_clinical_platform
Revises:
Create Date: 2026-12-09
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect
from database import Base
import models  # noqa: F401

revision: str = "0001_clinical_platform"
down_revision: Union[str, None] = None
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
        op.execute("CREATE EXTENSION IF NOT EXISTS vector;")

    # Create any missing tables from current SQLAlchemy metadata
    Base.metadata.create_all(bind=bind)

    # Idempotently add new columns if upgrading an existing pre-v2 database
    _ensure_column("patient_profiles", sa.Column("allergies", sa.Text(), nullable=True))
    _ensure_column("patient_profiles", sa.Column("current_medications", sa.Text(), nullable=True))
    _ensure_column("patient_profiles", sa.Column("chronic_conditions", sa.Text(), nullable=True))
    _ensure_column(
        "patient_profiles",
        sa.Column("is_pregnant_or_nursing", sa.Boolean(), server_default=sa.false(), nullable=True),
    )
    _ensure_column(
        "patient_profiles",
        sa.Column("caffeine_sensitive", sa.Boolean(), server_default=sa.false(), nullable=True),
    )
    _ensure_column("patient_profiles", sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True))

    _ensure_column("assessments", sa.Column("dominant_dosha", sa.String(), nullable=True))
    _ensure_column("assessments", sa.Column("vata_percentage", sa.Float(), nullable=True))
    _ensure_column("assessments", sa.Column("pitta_percentage", sa.Float(), nullable=True))
    _ensure_column("assessments", sa.Column("kapha_percentage", sa.Float(), nullable=True))
    _ensure_column("assessments", sa.Column("bmi", sa.Float(), nullable=True))
    _ensure_column("assessments", sa.Column("answers_json", sa.Text(), nullable=True))


def downgrade() -> None:
    for table in ("audit_logs", "clinical_notes", "care_plans", "lab_reports", "chat_messages", "chat_sessions"):
        bind = op.get_bind()
        if table in inspect(bind).get_table_names():
            op.drop_table(table)
