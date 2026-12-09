from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from api.deps import require_roles
from database import ACTIVE_DB_BACKEND, get_db
from models import (
    Assessment,
    AuditLog,
    CarePlan,
    ChatMessage,
    FoodGuidance,
    LabReport,
    PharmacyProduct,
    Product,
    User,
    UserRole,
)
from schemas import AuditLogResponse

router = APIRouter(prefix="/admin", tags=["Admin Telemetry & Audit"])


@router.get("/metrics")
def get_admin_metrics(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
):
    avg_latency = (
        db.query(func.avg(ChatMessage.latency_ms))
        .filter(ChatMessage.sender == "ai", ChatMessage.latency_ms.isnot(None))
        .scalar()
    )
    return {
        "db_backend": ACTIVE_DB_BACKEND,
        "counts": {
            "users": db.query(User).count(),
            "products": db.query(Product).count(),
            "pharmacy_products": db.query(PharmacyProduct).count(),
            "food_guidance": db.query(FoodGuidance).count(),
            "assessments": db.query(Assessment).count(),
            "lab_reports": db.query(LabReport).count(),
            "care_plans": db.query(CarePlan).count(),
            "chat_messages": db.query(ChatMessage).count(),
        },
        "avg_llm_latency_ms": round(float(avg_latency), 2) if avg_latency else None,
    }


@router.get("/audit-logs", response_model=List[AuditLogResponse])
def get_audit_logs(
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
):
    return (
        db.query(AuditLog)
        .order_by(AuditLog.created_at.desc())
        .limit(min(limit, 200))
        .all()
    )
