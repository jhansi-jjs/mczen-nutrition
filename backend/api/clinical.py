import json
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from api.care_plans import _serialize_plan
from api.deps import require_roles
from api.labs import _serialize_lab
from database import get_db
from models import Assessment, CarePlan, ClinicalNote, LabReport, PatientProfile, User, UserRole
from schemas import (
    AssessmentResponse,
    ClinicalNoteCreate,
    ClinicalNoteResponse,
    PatientProfileResponse,
)
from services.audit_service import log_audit
from services.dosha_service import DOSHA_GENERAL_GUIDANCE

router = APIRouter(prefix="/clinical", tags=["Clinician Workspace"])


@router.get("/patients", response_model=List[PatientProfileResponse])
def list_patients(
    search: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.DOCTOR, UserRole.NUTRITIONIST, UserRole.ADMIN)),
):
    query = db.query(PatientProfile).join(User, PatientProfile.user_id == User.id)
    if search:
        like_term = f"%{search}%"
        query = query.filter(PatientProfile.full_name.ilike(like_term))
    return query.order_by(PatientProfile.id.desc()).all()


@router.get("/patients/{patient_id}")
def get_patient_clinical_chart(
    patient_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.DOCTOR, UserRole.NUTRITIONIST, UserRole.ADMIN)),
):
    profile = db.query(PatientProfile).filter(PatientProfile.id == patient_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Patient not found")

    assessments = (
        db.query(Assessment)
        .filter(Assessment.patient_id == patient_id)
        .order_by(Assessment.created_at.desc())
        .all()
    )
    labs = (
        db.query(LabReport)
        .filter(LabReport.patient_id == patient_id)
        .order_by(LabReport.created_at.desc())
        .all()
    )
    plans = (
        db.query(CarePlan)
        .filter(CarePlan.patient_id == patient_id)
        .order_by(CarePlan.created_at.desc())
        .all()
    )
    notes = (
        db.query(ClinicalNote)
        .filter(ClinicalNote.patient_id == patient_id)
        .order_by(ClinicalNote.created_at.desc())
        .all()
    )

    serialized_assessments = [
        AssessmentResponse(
            id=a.id,
            patient_id=a.patient_id,
            created_at=a.created_at,
            dominant_dosha=a.dominant_dosha,
            vata_percentage=a.vata_percentage,
            pitta_percentage=a.pitta_percentage,
            kapha_percentage=a.kapha_percentage,
            bmi=a.bmi,
            disease_risk_score=a.disease_risk_score,
            nutrition_score=a.nutrition_score,
            sleep_score=a.sleep_score,
            ai_summary=a.ai_summary,
            ai_recommendations=a.ai_recommendations,
            dosha_diet_guidance=DOSHA_GENERAL_GUIDANCE.get((a.dominant_dosha or "").split("-")[0]),
        )
        for a in assessments
    ]

    log_audit(db, current_user, "CLINICAL_CHART_VIEWED", "patient_profile", str(patient_id))

    return {
        "profile": PatientProfileResponse.model_validate(profile),
        "assessments": serialized_assessments,
        "lab_reports": [_serialize_lab(r) for r in labs],
        "care_plans": [_serialize_plan(p) for p in plans],
        "clinical_notes": [ClinicalNoteResponse.model_validate(n) for n in notes],
    }


@router.post("/patients/{patient_id}/notes", response_model=ClinicalNoteResponse, status_code=status.HTTP_201_CREATED)
def add_clinical_note(
    patient_id: int,
    payload: ClinicalNoteCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.DOCTOR, UserRole.NUTRITIONIST, UserRole.ADMIN)),
):
    profile = db.query(PatientProfile).filter(PatientProfile.id == patient_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Patient not found")

    note = ClinicalNote(
        patient_id=patient_id,
        author_user_id=current_user.id,
        subjective=payload.subjective,
        objective=payload.objective,
        assessment=payload.assessment,
        plan=payload.plan,
    )
    db.add(note)
    db.commit()
    db.refresh(note)

    log_audit(db, current_user, "CLINICAL_NOTE_CREATED", "clinical_note", str(note.id), {"patient_id": patient_id})
    return note
