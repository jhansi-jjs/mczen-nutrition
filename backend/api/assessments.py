import json
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from api.deps import get_current_active_user, resolve_target_patient_profile
from database import get_db
from models import Assessment, User
from schemas import AssessmentResponse, DoshaAssessmentRequest
from services.audit_service import log_audit
from services.dosha_service import (
    DOSHA_GENERAL_GUIDANCE,
    DOSHA_QUESTIONS,
    calculate_dosha_assessment,
)
from services.llm_router import generate_chat_completion

router = APIRouter(prefix="/assessments", tags=["Dosha & Clinical Assessments"])


@router.get("/questions")
def get_dosha_questions():
    """Returns the structured 12-question Ayurvedic Prakriti assessment questionnaire."""
    return {"questions": DOSHA_QUESTIONS}


@router.post("/dosha", response_model=AssessmentResponse)
def submit_dosha_assessment(
    payload: DoshaAssessmentRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    profile = resolve_target_patient_profile(db, current_user, payload.patient_id)

    try:
        result = calculate_dosha_assessment(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    # Persist real metrics onto PatientProfile
    if payload.full_name:
        profile.full_name = payload.full_name
    profile.age = payload.age
    profile.gender = payload.gender
    profile.height = payload.height_cm
    profile.weight = payload.weight_kg
    profile.bmi = result["bmi"]
    profile.dosha = result["dominant_dosha"]
    profile.vata_percentage = result["vata_percentage"]
    profile.pitta_percentage = result["pitta_percentage"]
    profile.kapha_percentage = result["kapha_percentage"]
    profile.health_score = result["health_score"]
    profile.stress_level = result["stress_level"]
    profile.allergies = payload.allergies
    profile.current_medications = payload.current_medications
    profile.chronic_conditions = payload.chronic_conditions
    profile.is_pregnant_or_nursing = payload.is_pregnant_or_nursing
    profile.caffeine_sensitive = payload.caffeine_sensitive

    ai_summary = (
        f"Assessed Constitution: {result['dominant_dosha']} "
        f"(Vata {result['vata_percentage']}%, Pitta {result['pitta_percentage']}%, Kapha {result['kapha_percentage']}%). "
        f"BMI: {result['bmi']}, Health Score: {result['health_score']}/100, Stress: {result['stress_level']}."
    )
    ai_recommendations = "; ".join(result["dosha_diet_guidance"]["favor"]) if result.get("dosha_diet_guidance") else ""

    try:
        llm_prompt = (
            f"Patient Dosha Assessment Result: {ai_summary}\n"
            f"Sleep Score: {result['sleep_score']}/100, Nutrition Score: {result['nutrition_score']}/100.\n"
            "Write a concise 3-sentence clinical wellness summary and daily routine recommendation."
        )
        llm_text, _, _ = generate_chat_completion(
            "You are McZEN AI Ayurvedic Clinical Advisor. Be concise, practical, and non-diagnostic.",
            llm_prompt,
            temperature=0.2,
        )
        ai_summary = llm_text
    except Exception:
        pass

    assessment = Assessment(
        patient_id=profile.id,
        dominant_dosha=result["dominant_dosha"],
        vata_percentage=result["vata_percentage"],
        pitta_percentage=result["pitta_percentage"],
        kapha_percentage=result["kapha_percentage"],
        bmi=result["bmi"],
        disease_risk_score=result["disease_risk_score"],
        nutrition_score=result["nutrition_score"],
        sleep_score=result["sleep_score"],
        answers_json=json.dumps([a.model_dump() for a in payload.answers]),
        ai_summary=ai_summary,
        ai_recommendations=ai_recommendations,
    )
    db.add(assessment)
    db.commit()
    db.refresh(assessment)

    log_audit(
        db,
        current_user,
        "DOSHA_ASSESSED",
        "assessment",
        str(assessment.id),
        {"patient_id": profile.id, "dominant_dosha": result["dominant_dosha"]},
    )

    return AssessmentResponse(
        id=assessment.id,
        patient_id=assessment.patient_id,
        created_at=assessment.created_at,
        dominant_dosha=assessment.dominant_dosha,
        vata_percentage=assessment.vata_percentage,
        pitta_percentage=assessment.pitta_percentage,
        kapha_percentage=assessment.kapha_percentage,
        bmi=assessment.bmi,
        disease_risk_score=assessment.disease_risk_score,
        nutrition_score=assessment.nutrition_score,
        sleep_score=assessment.sleep_score,
        ai_summary=assessment.ai_summary,
        ai_recommendations=assessment.ai_recommendations,
        dosha_diet_guidance=result.get("dosha_diet_guidance"),
    )


@router.get("/history", response_model=List[AssessmentResponse])
def get_assessment_history(
    patient_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    profile = resolve_target_patient_profile(db, current_user, patient_id)
    rows = (
        db.query(Assessment)
        .filter(Assessment.patient_id == profile.id)
        .order_by(Assessment.created_at.desc())
        .all()
    )
    output: List[AssessmentResponse] = []
    for row in rows:
        primary = (row.dominant_dosha or "").split("-")[0]
        output.append(
            AssessmentResponse(
                id=row.id,
                patient_id=row.patient_id,
                created_at=row.created_at,
                dominant_dosha=row.dominant_dosha,
                vata_percentage=row.vata_percentage,
                pitta_percentage=row.pitta_percentage,
                kapha_percentage=row.kapha_percentage,
                bmi=row.bmi,
                disease_risk_score=row.disease_risk_score,
                nutrition_score=row.nutrition_score,
                sleep_score=row.sleep_score,
                ai_summary=row.ai_summary,
                ai_recommendations=row.ai_recommendations,
                dosha_diet_guidance=DOSHA_GENERAL_GUIDANCE.get(primary),
            )
        )
    return output
