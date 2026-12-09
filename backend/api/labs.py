import json
from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from api.deps import get_current_active_user, resolve_target_patient_profile
from database import get_db
from models import LabReport, User
from schemas import (
    BiomarkerItem,
    DailyRegimenStep,
    ExerciseRecommendation,
    LabReportResponse,
    ManualLabAnalyzeRequest,
    SupplementSuggestion,
)
from services.audit_service import log_audit
from services.lab_service import (
    build_supportive_recommendations,
    evaluate_biomarkers,
    extract_biomarkers_from_file,
    generate_lab_interpretation,
)

router = APIRouter(prefix="/labs", tags=["Lab Report OCR & Biomarker Analyzer"])


def _serialize_lab(row: LabReport) -> LabReportResponse:
    biomarkers = [BiomarkerItem(**b) for b in (json.loads(row.biomarkers_json) if row.biomarkers_json else [])]
    risk_flags = json.loads(row.risk_flags_json) if row.risk_flags_json else []
    tags = json.loads(row.recommended_tags_json) if row.recommended_tags_json else []
    remedies = json.loads(row.home_remedies_json) if row.home_remedies_json else []
    company_supps = [
        SupplementSuggestion(**s)
        for s in (json.loads(row.company_supplements_json) if row.company_supplements_json else [])
    ]
    pharmacy_supps = [
        SupplementSuggestion(**s)
        for s in (json.loads(row.pharmacy_options_json) if row.pharmacy_options_json else [])
    ]
    exercises = [
        ExerciseRecommendation(**e)
        for e in (json.loads(row.recommended_exercises_json) if row.recommended_exercises_json else [])
    ]
    regimen = [
        DailyRegimenStep(**r)
        for r in (json.loads(row.daily_regimen_json) if row.daily_regimen_json else [])
    ]
    return LabReportResponse(
        id=row.id,
        patient_id=row.patient_id,
        filename=row.filename,
        report_category=row.report_category or "GENERAL_LAB",
        triage_level=row.triage_level or "ROUTINE_WELLNESS",
        treat_at_home_safe=True if row.treat_at_home_safe is None else bool(row.treat_at_home_safe),
        doctor_visit_required=bool(row.doctor_visit_required),
        doctor_recommendation=row.doctor_recommendation,
        biomarkers=biomarkers,
        risk_flags=risk_flags,
        recommended_tags=tags,
        home_remedies=remedies,
        company_supplements=company_supps,
        pharmacy_options=pharmacy_supps,
        recommended_exercises=exercises,
        daily_regimen=regimen,
        ai_interpretation=row.ai_interpretation,
        created_at=row.created_at,
    )


def _persist_lab_analysis(
    db: Session,
    current_user: User,
    profile_id: int,
    profile,
    filename: str,
    raw_biomarkers: List[BiomarkerItem],
    notes: Optional[str] = None,
    precomputed_interpretation: Optional[str] = None,
) -> LabReport:
    (
        evaluated,
        risk_flags,
        tags,
        report_category,
        treat_at_home_safe,
        doctor_required,
        triage_level,
        doctor_reason,
    ) = evaluate_biomarkers(raw_biomarkers, notes=notes)

    home_remedies, company_supps, pharmacy_supps, exercises, regimen = build_supportive_recommendations(
        db=db,
        biomarkers=evaluated,
        risk_flags=risk_flags,
        recommended_tags=tags,
        triage_level=triage_level,
        profile=profile,
    )

    interpretation = precomputed_interpretation or generate_lab_interpretation(
        biomarkers=evaluated,
        risk_flags=risk_flags,
        recommended_tags=tags,
        triage_level=triage_level,
        doctor_recommendation=doctor_reason,
        profile=profile,
    )

    record = LabReport(
        patient_id=profile_id,
        uploaded_by_user_id=current_user.id,
        filename=filename,
        report_category=report_category,
        triage_level=triage_level,
        treat_at_home_safe=treat_at_home_safe,
        doctor_visit_required=doctor_required,
        doctor_recommendation=doctor_reason,
        biomarkers_json=json.dumps([b.model_dump() for b in evaluated]),
        risk_flags_json=json.dumps(risk_flags),
        recommended_tags_json=json.dumps(tags),
        home_remedies_json=json.dumps(home_remedies),
        company_supplements_json=json.dumps([s.model_dump() for s in company_supps]),
        pharmacy_options_json=json.dumps([s.model_dump() for s in pharmacy_supps]),
        recommended_exercises_json=json.dumps([e.model_dump() for e in exercises]),
        daily_regimen_json=json.dumps([r.model_dump() for r in regimen]),
        ai_interpretation=interpretation,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


@router.post("/analyze-panel", response_model=LabReportResponse, status_code=status.HTTP_201_CREATED)
def analyze_manual_lab_panel(
    payload: ManualLabAnalyzeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    profile = resolve_target_patient_profile(db, current_user, payload.patient_id)
    if not payload.biomarkers and not payload.notes:
        raise HTTPException(status_code=400, detail="Provide at least one biomarker value or clinical report note.")

    record = _persist_lab_analysis(
        db=db,
        current_user=current_user,
        profile_id=profile.id,
        profile=profile,
        filename=payload.report_title,
        raw_biomarkers=payload.biomarkers,
        notes=payload.notes,
    )
    log_audit(db, current_user, "LAB_PANEL_ANALYZED", "lab_report", str(record.id), {"triage": record.triage_level})
    return _serialize_lab(record)


@router.post("/analyze", response_model=LabReportResponse, status_code=status.HTTP_201_CREATED)
async def analyze_uploaded_lab_report(
    file: UploadFile = File(...),
    patient_id: Optional[int] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    profile = resolve_target_patient_profile(db, current_user, patient_id)
    allowed_types = {"image/png", "image/jpeg", "image/jpg", "image/webp", "application/pdf"}
    if file.content_type not in allowed_types:
        raise HTTPException(status_code=400, detail="Unsupported file type. Upload PNG, JPG, WEBP, or PDF.")

    file_bytes = await file.read()
    if not file_bytes or len(file_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File must be non-empty and under 10MB.")

    try:
        raw_biomarkers, notes, precomputed_interp = extract_biomarkers_from_file(file_bytes, file.content_type)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Could not extract lab biomarkers from file: {exc}")

    record = _persist_lab_analysis(
        db=db,
        current_user=current_user,
        profile_id=profile.id,
        profile=profile,
        filename=file.filename or "scanned_lab_report",
        raw_biomarkers=raw_biomarkers,
        notes=notes,
        precomputed_interpretation=precomputed_interp,
    )
    log_audit(db, current_user, "LAB_OCR_ANALYZED", "lab_report", str(record.id), {"filename": record.filename, "triage": record.triage_level})
    return _serialize_lab(record)


@router.get("", response_model=List[LabReportResponse])
def list_lab_reports(
    patient_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    profile = resolve_target_patient_profile(db, current_user, patient_id)
    rows = (
        db.query(LabReport)
        .filter(LabReport.patient_id == profile.id)
        .order_by(LabReport.created_at.desc())
        .all()
    )
    return [_serialize_lab(r) for r in rows]
