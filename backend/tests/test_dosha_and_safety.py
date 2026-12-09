import pytest
from models import PatientProfile, Product
from schemas import DoshaAssessmentRequest, DoshaQuestionAnswer
from services.dosha_service import DOSHA_QUESTIONS, calculate_dosha_assessment
from services.safety_service import evaluate_product_safety


def test_dosha_assessment_normalization_and_bmi():
    answers = [
        DoshaQuestionAnswer(question_id=q["id"], selected_dosha="Vata" if i < 8 else "Pitta")
        for i, q in enumerate(DOSHA_QUESTIONS)
    ]
    payload = DoshaAssessmentRequest(
        age=28,
        gender="Female",
        height_cm=165.0,
        weight_kg=60.0,
        sleep_hours=7.5,
        stress_rating=4,
        diet_quality_rating=8,
        answers=answers,
    )
    res = calculate_dosha_assessment(payload)
    total = round(res["vata_percentage"] + res["pitta_percentage"] + res["kapha_percentage"], 1)
    assert total == 100.0
    assert res["dominant_dosha"] == "Vata"
    assert res["bmi"] == 22.04
    assert res["dosha_diet_guidance"] is not None


def test_dosha_assessment_invalid_choice_raises():
    payload = DoshaAssessmentRequest(
        age=30,
        gender="Male",
        height_cm=175.0,
        weight_kg=70.0,
        answers=[
            DoshaQuestionAnswer(question_id="body_frame", selected_dosha="Invalid"),
            DoshaQuestionAnswer(question_id="skin_texture", selected_dosha="Pitta"),
            DoshaQuestionAnswer(question_id="digestion_agni", selected_dosha="Kapha"),
        ],
    )
    with pytest.raises(ValueError):
        calculate_dosha_assessment(payload)


def test_safety_pediatric_and_pregnancy_contraindications():
    cysteb = Product(
        name="Cysteb",
        category="PCOD/PCOS hormonal support",
        ingredients="Myo-Inositol (550 mg), NAC (15 mg)",
        warnings="Not intended for individuals under 12 years; Consult healthcare provider if pregnant",
    )
    child_profile = PatientProfile(full_name="Child", age=10, is_pregnant_or_nursing=False)
    alert_child = evaluate_product_safety(cysteb, child_profile)
    assert alert_child.severity == "CONTRAINDICATED"

    pregnant_profile = PatientProfile(full_name="Adult", age=28, is_pregnant_or_nursing=True)
    alert_preg = evaluate_product_safety(cysteb, pregnant_profile)
    assert alert_preg.severity == "CONTRAINDICATED"


def test_safety_soy_allergy_and_caffeine_caution():
    lass = Product(
        name="Lass Health",
        ingredients="Soya Isoflavones (40%) (100 mg), Calcium Carbonate",
        warnings="",
    )
    allergic = PatientProfile(full_name="Allergic", age=48, allergies="soy, peanuts")
    assert evaluate_product_safety(lass, allergic).severity == "CONTRAINDICATED"

    coffee = Product(
        name="Aura Stress Free Coffee",
        ingredients="Instant Coffee Powder (3 g), Ashwagandha Extract (300 mg)",
        warnings="",
    )
    caffeine_sens = PatientProfile(full_name="Sensitive", age=32, caffeine_sensitive=True)
    assert evaluate_product_safety(coffee, caffeine_sens).severity == "CAUTION"


def test_safety_medication_interaction_and_safe():
    abdo = Product(
        name="Abdo Health",
        ingredients="Curcumin extract (200 mg), Piperine (5 mg), Triphala extract",
        warnings="",
    )
    on_warfarin = PatientProfile(full_name="Medicated", age=55, current_medications="Warfarin 5mg")
    assert evaluate_product_safety(abdo, on_warfarin).severity == "CAUTION"

    healthy = PatientProfile(full_name="Healthy", age=30, is_pregnant_or_nursing=False)
    assert evaluate_product_safety(abdo, healthy).severity == "SAFE"
