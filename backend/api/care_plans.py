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
from models import CarePlan, LabReport, PatientProfile, User, UserRole
from schemas import (
    CarePlanGenerateRequest,
    CarePlanProgressUpdate,
    CarePlanResponse,
    CarePlanReviewRequest,
    CarePlanSpecialistCustomizeRequest,
    ExerciseRecommendation,
    RegimenItem,
    SkinHairRoutineItem,
)
from services.audit_service import log_audit
from services.care_plan_service import build_care_plan
from services.safety_service import screen_patient_clinical_risks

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
    skin_hair_routine = [
        SkinHairRoutineItem(**s)
        for s in (json.loads(plan.skin_hair_routine_json) if plan.skin_hair_routine_json else [])
    ]
    progress = json.loads(plan.progress_json) if plan.progress_json else {"completed_days": [], "checked_tasks": {}, "reminders_enabled": True}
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
        specialist_notes=plan.specialist_notes,
        doctor_review_notes=plan.doctor_review_notes,
        seasonal_regimen=plan.seasonal_regimen,
        skin_hair_routine=skin_hair_routine,
        progress=progress,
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
    is_doctor = current_user.role == UserRole.DOCTOR

    plan = CarePlan(
        patient_id=profile.id,
        created_by_user_id=current_user.id,
        approved_by_user_id=current_user.id if is_doctor else None,
        status="APPROVED" if is_doctor else ("SPECIALIST_REVIEWED" if current_user.role in {UserRole.SPECIALIST, UserRole.NUTRITIONIST} else "DRAFT"),
        title=title,
        goal_tags_json=json.dumps(built["goal_tags"]),
        regimen_json=json.dumps(built["regimen"]),
        pharmacy_regimen_json=json.dumps(built["pharmacy_regimen"]),
        dietary_plan_json=json.dumps(built["dietary_plan"]),
        recommended_exercises_json=json.dumps(built["recommended_exercises"]),
        skin_hair_routine_json=json.dumps(built.get("skin_hair_routine", [])),
        lifestyle_notes=str(built["lifestyle_notes"]),
        approved_at=datetime.now(timezone.utc) if is_doctor else None,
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


@router.get("/queue")
def get_care_plan_review_queue(
    status_filter: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.DOCTOR, UserRole.SPECIALIST)),
):
    """Returns pending and reviewed 30-day care plans across all patients with clinical risk summaries."""
    query = db.query(CarePlan)
    if status_filter:
        query = query.filter(CarePlan.status == status_filter.upper())
    plans = query.order_by(CarePlan.created_at.desc()).all()

    results = []
    for p in plans:
        prof = db.query(PatientProfile).filter(PatientProfile.id == p.patient_id).first()
        latest_lab = (
            db.query(LabReport)
            .filter(LabReport.patient_id == p.patient_id)
            .order_by(LabReport.created_at.desc())
            .first()
        )
        risks = screen_patient_clinical_risks(db, prof) if prof else []
        results.append(
            {
                "plan": _serialize_plan(p),
                "patient": {
                    "id": prof.id if prof else p.patient_id,
                    "full_name": prof.full_name if prof else "Unknown",
                    "age": prof.age if prof else None,
                    "gender": prof.gender if prof else None,
                    "dosha": prof.dosha if prof else None,
                    "is_pregnant_or_nursing": bool(prof.is_pregnant_or_nursing) if prof else False,
                    "caffeine_sensitive": bool(prof.caffeine_sensitive) if prof else False,
                    "allergies": prof.allergies if prof else None,
                    "current_medications": prof.current_medications if prof else None,
                    "chronic_conditions": prof.chronic_conditions if prof else None,
                    "skin_type": prof.skin_type if prof else None,
                    "skin_concerns": prof.skin_concerns if prof else None,
                    "hair_scalp_concerns": prof.hair_scalp_concerns if prof else None,
                    "current_supplements": prof.current_supplements if prof else None,
                },
                "safety_risks": [r.model_dump() for r in risks],
                "latest_lab_triage": latest_lab.triage_level if latest_lab else None,
            }
        )
    return results


@router.patch("/{plan_id}/specialist-customize", response_model=CarePlanResponse)
def specialist_customize_care_plan(
    plan_id: int,
    payload: CarePlanSpecialistCustomizeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.SPECIALIST, UserRole.DOCTOR)),
):
    plan = db.query(CarePlan).filter(CarePlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Care plan not found")

    if payload.seasonal_regimen is not None:
        plan.seasonal_regimen = payload.seasonal_regimen
    if payload.specialist_notes is not None:
        plan.specialist_notes = payload.specialist_notes
    if payload.dietary_plan is not None:
        plan.dietary_plan_json = json.dumps(payload.dietary_plan)
    if payload.regimen is not None:
        plan.regimen_json = json.dumps([r.model_dump() for r in payload.regimen])
    if payload.skin_hair_routine is not None:
        plan.skin_hair_routine_json = json.dumps([r.model_dump() for r in payload.skin_hair_routine])
    if plan.status == "DRAFT":
        plan.status = "SPECIALIST_REVIEWED"

    db.commit()
    db.refresh(plan)
    log_audit(db, current_user, "CARE_PLAN_SPECIALIST_CUSTOMIZED", "care_plan", str(plan.id))
    return _serialize_plan(plan)


@router.patch("/{plan_id}/review", response_model=CarePlanResponse)
def doctor_review_care_plan(
    plan_id: int,
    payload: CarePlanReviewRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.DOCTOR)),
):
    """Doctor-only endpoint to edit, approve, or reject a patient's 30-day care plan."""
    plan = db.query(CarePlan).filter(CarePlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Care plan not found")

    if payload.title is not None:
        plan.title = payload.title
    if payload.regimen is not None:
        plan.regimen_json = json.dumps([r.model_dump() for r in payload.regimen])
    if payload.skin_hair_routine is not None:
        plan.skin_hair_routine_json = json.dumps([r.model_dump() for r in payload.skin_hair_routine])
    if payload.pharmacy_regimen is not None:
        plan.pharmacy_regimen_json = json.dumps([r.model_dump() for r in payload.pharmacy_regimen])
    if payload.lifestyle_notes is not None:
        plan.lifestyle_notes = payload.lifestyle_notes
    if payload.doctor_review_notes is not None:
        plan.doctor_review_notes = payload.doctor_review_notes

    plan.status = payload.decision
    plan.approved_by_user_id = current_user.id
    plan.approved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(plan)

    log_audit(
        db,
        current_user,
        f"CARE_PLAN_{payload.decision}",
        "care_plan",
        str(plan.id),
        {"notes": payload.doctor_review_notes},
    )
    return _serialize_plan(plan)


@router.patch("/{plan_id}/approve", response_model=CarePlanResponse)
def approve_care_plan(
    plan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.DOCTOR)),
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


@router.patch("/{plan_id}/progress", response_model=CarePlanResponse)
def update_care_plan_progress(
    plan_id: int,
    payload: CarePlanProgressUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    plan = db.query(CarePlan).filter(CarePlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Care plan not found")
    resolve_target_patient_profile(db, current_user, plan.patient_id)
    plan.progress_json = json.dumps(payload.model_dump())
    db.commit()
    db.refresh(plan)
    log_audit(db, current_user, "CARE_PLAN_PROGRESS_UPDATED", "care_plan", str(plan.id))
    return _serialize_plan(plan)
