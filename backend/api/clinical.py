import json
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from api.care_plans import _serialize_plan
from api.deps import CLINICIAN_ROLES, get_current_active_user, require_roles, resolve_target_patient_profile
from api.labs import _serialize_lab
from database import get_db
from models import Assessment, AuditLog, CarePlan, ClinicalNote, LabReport, PatientProfile, SafetyRule, User, UserRole
from schemas import (
    AssessmentResponse,
    AuditLogResponse,
    ClinicalNoteCreate,
    ClinicalNoteResponse,
    PatientProfileResponse,
    SafetyCheckRequest,
    SafetyGateResponse,
    SafetyRuleResponse,
)
from services.audit_service import log_audit
from services.dosha_service import DOSHA_GENERAL_GUIDANCE
from services.safety_service import _extract_lab_biomarker_flags, evaluate_query_safety_gate, screen_patient_clinical_risks

router = APIRouter(prefix="/clinical", tags=["Clinician Workspace"])


@router.get("/patients", response_model=List[PatientProfileResponse])
def list_patients(
    search: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.DOCTOR, UserRole.SPECIALIST)),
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
    current_user: User = Depends(require_roles(UserRole.DOCTOR, UserRole.SPECIALIST)),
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

    safety_alerts = screen_patient_clinical_risks(db, profile)
    supp_blob = " ".join(
        filter(None, [profile.current_supplements, profile.skin_concerns, profile.hair_scalp_concerns])
    ).strip()
    if supp_blob:
        _, _, extra_alerts = evaluate_query_safety_gate(db, supp_blob, profile)
        for ea in extra_alerts:
            if not any(a.rule_code == ea.rule_code and a.product_name == ea.product_name for a in safety_alerts):
                safety_alerts.append(ea)
    has_labs, lab_markers = _extract_lab_biomarker_flags(labs)
    if (profile.hair_scalp_concerns or "").lower() not in ("", "none") and not has_labs:
        from schemas import SafetyAlert

        safety_alerts.append(
            SafetyAlert(
                product_name="Hair-Fall Micronutrient Labs",
                severity="CAUTION",
                reason="Hair/scalp concerns reported without baseline lab panel (Ferritin, Vitamin D, B12, TSH). Screen before high-dose Biotin or hair supplements.",
                rule_code="HAIR_LAB_PANEL_MISSING",
                alternative_suggestion="Order serum Ferritin, 25-OH Vitamin D, Vitamin B12, and TSH.",
            )
        )
    log_audit(db, current_user, "CLINICAL_CHART_VIEWED", "patient_profile", str(patient_id))

    return {
        "profile": PatientProfileResponse.model_validate(profile),
        "safety_alerts": safety_alerts,
        "hair_skin_biomarkers": lab_markers,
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
    current_user: User = Depends(require_roles(UserRole.DOCTOR, UserRole.SPECIALIST)),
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


@router.post("/safety-check", response_model=SafetyGateResponse)
def run_deterministic_safety_check(
    payload: SafetyCheckRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    profile = resolve_target_patient_profile(db, current_user, payload.patient_id)
    status_str, blocked, alerts = evaluate_query_safety_gate(db, payload.query_or_substance, profile)
    if blocked:
        log_audit(
            db,
            current_user,
            "SAFETY_GATE_BLOCKED",
            "patient_profile",
            str(profile.id),
            {"substance": payload.query_or_substance, "rules": [a.rule_code for a in alerts]},
        )
    return SafetyGateResponse(overall_status=status_str, blocked=blocked, alerts=alerts)


@router.get("/safety-rules", response_model=List[SafetyRuleResponse])
def list_safety_rules(
    category: str | None = None,
    db: Session = Depends(get_db),
):
    query = db.query(SafetyRule).filter(SafetyRule.is_active.is_(True))
    if category:
        query = query.filter(SafetyRule.rule_category == category)
    return query.order_by(SafetyRule.id.asc()).all()


@router.get("/audit-logs", response_model=List[AuditLogResponse])
def list_clinical_audit_logs(
    limit: int = 80,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.DOCTOR, UserRole.SPECIALIST)),
):
    """Immutable clinical audit trail accessible to licensed clinicians/specialists (no Admin portal)."""
    return (
        db.query(AuditLog)
        .order_by(AuditLog.created_at.desc())
        .limit(min(limit, 250))
        .all()
    )
