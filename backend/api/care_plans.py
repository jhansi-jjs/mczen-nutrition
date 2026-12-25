import json
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from api.deps import (
    CLINICIAN_ROLES,
    get_current_active_user,
    require_roles,
    resolve_target_patient_profile,
)
from database import get_db
from models import CarePlan, User, UserRole
from schemas import CarePlanGenerateRequest, CarePlanResponse, ExerciseRecommendation, RegimenItem
from services.audit_service import log_audit
from services.care_plan_service import build_care_plan

router = APIRouter(prefix="/care-plans", tags=["Personalized Care Plans"])


def _serialize_plan(plan: CarePlan) -> CarePlanResponse:
    goals = json.loads(plan.goal_tags_json) if plan.goal_tags_json else []
    regimen = [RegimenItem(**r) for r in (json.loads(plan.regimen_json) if plan.regimen_json else [])]
    pharmacy_regimen = [
        RegimenItem(**r) for r in (json.loads(plan.pharmacy_regimen_json) if plan.pharmacy_regimen_json else [])
    ]
    diet = json.loads(plan.dietary_plan_json) if plan.dietary_plan_json else {}
    exercises = [
        ExerciseRecommendation(**e)
        for e in (json.loads(plan.recommended_exercises_json) if plan.recommended_exercises_json else [])
    ]
    return CarePlanResponse(
        id=plan.id,
        patient_id=plan.patient_id,
        status=plan.status,
        title=plan.title,
        goal_tags=goals,
        regimen=regimen,
        pharmacy_regimen=pharmacy_regimen,
        dietary_plan=diet,
        recommended_exercises=exercises,
        lifestyle_notes=plan.lifestyle_notes,
        created_at=plan.created_at,
        approved_at=plan.approved_at,
    )


@router.post("/generate", response_model=CarePlanResponse, status_code=status.HTTP_201_CREATED)
def generate_care_plan(
    payload: CarePlanGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    profile = resolve_target_patient_profile(db, current_user, payload.patient_id)
    built = build_care_plan(db, payload.health_goals, profile)

    extra_count = max(0, len(payload.health_goals) - 4)
    goal_summary = ", ".join(payload.health_goals[:4]) + (f" +{extra_count} more" if extra_count > 0 else "")
    title = payload.title or f"30-Day Clinical Plan ({goal_summary})"
    is_clinician = current_user.role in CLINICIAN_ROLES

    plan = CarePlan(
        patient_id=profile.id,
        created_by_user_id=current_user.id,
        approved_by_user_id=current_user.id if is_clinician else None,
        status="APPROVED" if is_clinician else "DRAFT",
        title=title,
        goal_tags_json=json.dumps(built["goal_tags"]),
        regimen_json=json.dumps(built["regimen"]),
        pharmacy_regimen_json=json.dumps(built["pharmacy_regimen"]),
        dietary_plan_json=json.dumps(built["dietary_plan"]),
        recommended_exercises_json=json.dumps(built["recommended_exercises"]),
        lifestyle_notes=str(built["lifestyle_notes"]),
        approved_at=datetime.now(timezone.utc) if is_clinician else None,
    )
    db.add(plan)
    db.commit()
    db.refresh(plan)

    log_audit(db, current_user, "CARE_PLAN_GENERATED", "care_plan", str(plan.id), {"status": plan.status})
    return _serialize_plan(plan)


@router.get("", response_model=List[CarePlanResponse])
def list_care_plans(
    patient_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    profile = resolve_target_patient_profile(db, current_user, patient_id)
    rows = (
        db.query(CarePlan)
        .filter(CarePlan.patient_id == profile.id)
        .order_by(CarePlan.created_at.desc())
        .all()
    )
    return [_serialize_plan(r) for r in rows]


@router.patch("/{plan_id}/approve", response_model=CarePlanResponse)
def approve_care_plan(
    plan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.DOCTOR, UserRole.NUTRITIONIST, UserRole.ADMIN)),
):
    plan = db.query(CarePlan).filter(CarePlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Care plan not found")

    plan.status = "APPROVED"
    plan.approved_by_user_id = current_user.id
    plan.approved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(plan)

    log_audit(db, current_user, "CARE_PLAN_APPROVED", "care_plan", str(plan.id))
    return _serialize_plan(plan)
