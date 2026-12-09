import json
from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from api.deps import get_current_active_user, resolve_target_patient_profile
from database import get_db
from models import LabReport, User
from schemas import BiomarkerItem, LabReportResponse, ManualLabAnalyzeRequest
from services.audit_service import log_audit
from services.lab_service import (
    evaluate_biomarkers,
    extract_biomarkers_from_file,
    generate_lab_interpretation,
)

router = APIRouter(prefix="/labs", tags=["Lab Report OCR & Biomarker Analyzer"])


def _serialize_lab(row: LabReport) -> LabReportResponse:
    biomarkers = [BiomarkerItem(**b) for b in (json.loads(row.biomarkers_json) if row.biomarkers_json else [])]
    risk_flags = json.loads(row.risk_flags_json) if row.risk_flags_json else []
    tags = json.loads(row.recommended_tags_json) if row.recommended_tags_json else []
    return LabReportResponse(
        id=row.id,
        patient_id=row.patient_id,
        filename=row.filename,
        biomarkers=biomarkers,
        risk_flags=risk_flags,
        recommended_tags=tags,
        ai_interpretation=row.ai_interpretation,
        created_at=row.created_at,
    )


@router.post("/analyze-panel", response_model=LabReportResponse, status_code=status.HTTP_201_CREATED)
def analyze_manual_lab_panel(
    payload: ManualLabAnalyzeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    profile = resolve_target_patient_profile(db, current_user, payload.patient_id)
    if not payload.biomarkers:
        raise HTTPException(status_code=400, detail="At least one biomarker value is required.")

    evaluated, risk_flags, tags = evaluate_biomarkers(payload.biomarkers)
    interpretation = generate_lab_interpretation(evaluated, risk_flags, tags, profile)

    record = LabReport(
        patient_id=profile.id,
        uploaded_by_user_id=current_user.id,
        filename=payload.report_title,
        biomarkers_json=json.dumps([b.model_dump() for b in evaluated]),
        risk_flags_json=json.dumps(risk_flags),
        recommended_tags_json=json.dumps(tags),
        ai_interpretation=interpretation,
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    log_audit(db, current_user, "LAB_PANEL_ANALYZED", "lab_report", str(record.id), {"patient_id": profile.id})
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
    if not file_bytes or len(file_bytes) > 8 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File must be non-empty and under 8MB.")

    try:
        raw_biomarkers = extract_biomarkers_from_file(file_bytes, file.content_type)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Could not extract lab biomarkers from file: {exc}")

    evaluated, risk_flags, tags = evaluate_biomarkers(raw_biomarkers)
    interpretation = generate_lab_interpretation(evaluated, risk_flags, tags, profile)

    record = LabReport(
        patient_id=profile.id,
        uploaded_by_user_id=current_user.id,
        filename=file.filename or "uploaded_lab_report",
        biomarkers_json=json.dumps([b.model_dump() for b in evaluated]),
        risk_flags_json=json.dumps(risk_flags),
        recommended_tags_json=json.dumps(tags),
        ai_interpretation=interpretation,
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    log_audit(db, current_user, "LAB_OCR_ANALYZED", "lab_report", str(record.id), {"filename": record.filename})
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
