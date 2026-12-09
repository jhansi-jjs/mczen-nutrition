from typing import Any, Dict, List
from schemas import DoshaAssessmentRequest

DOSHA_QUESTIONS = [
    {
        "id": "body_frame",
        "domain": "Physical Constitution",
        "weight": 1.3,
        "question": "Which best describes your natural body build and weight pattern?",
        "options": {
            "Vata": "Lean, light frame; difficulty gaining weight",
            "Pitta": "Medium, muscular, proportionate build",
            "Kapha": "Solid, broader frame; gains weight easily",
        },
    },
    {
        "id": "skin_texture",
        "domain": "Physical Constitution",
        "weight": 1.0,
        "question": "How does your skin typically feel?",
        "options": {
            "Vata": "Dry, cool, thin, or prone to roughness",
            "Pitta": "Warm, sensitive, prone to redness or acne",
            "Kapha": "Smooth, cool, thick, or slightly oily",
        },
    },
    {
        "id": "digestion_agni",
        "domain": "Digestion & Metabolism",
        "weight": 1.5,
        "question": "How is your appetite and digestion (Agni)?",
        "options": {
            "Vata": "Irregular appetite; prone to gas, bloating, or constipation",
            "Pitta": "Strong, sharp appetite; irritable if meals are delayed, occasional acidity",
            "Kapha": "Steady but slow digestion; feels heavy after meals",
        },
    },
    {
        "id": "thermal_preference",
        "domain": "Thermoregulation",
        "weight": 1.1,
        "question": "What climate or temperature bothers you most?",
        "options": {
            "Vata": "Cold, windy, or dry weather (prefer warmth)",
            "Pitta": "Hot, humid summer weather (prefer cool spaces)",
            "Kapha": "Cold, damp, rainy weather (prefer warm & dry)",
        },
    },
    {
        "id": "sleep_pattern",
        "domain": "Sleep & Recovery",
        "weight": 1.3,
        "question": "What is your natural sleep quality like?",
        "options": {
            "Vata": "Light, interrupted sleep; racing thoughts at night",
            "Pitta": "Moderate duration, vivid dreams, wakes easily if warm",
            "Kapha": "Deep, prolonged sleep; hard to wake up refreshed",
        },
    },
    {
        "id": "stress_response",
        "domain": "Neuro-Endocrine Response",
        "weight": 1.4,
        "question": "How do you typically react under high stress?",
        "options": {
            "Vata": "Anxious, overwhelmed, restless, or worried",
            "Pitta": "Frustrated, irritable, impatient, or intense",
            "Kapha": "Withdrawn, sluggish, unmotivated, or emotionally heavy",
        },
    },
    {
        "id": "energy_cadence",
        "domain": "Energy & Stamina",
        "weight": 1.2,
        "question": "How does your daily energy behave?",
        "options": {
            "Vata": "Comes in quick bursts followed by sudden fatigue",
            "Pitta": "High, driven, goal-focused energy until burnout",
            "Kapha": "Steady, enduring stamina once moving, slow starter",
        },
    },
    {
        "id": "mind_memory",
        "domain": "Cognitive Style",
        "weight": 1.0,
        "question": "How do you learn and retain information?",
        "options": {
            "Vata": "Learns fast, forgets fast; creative and multitasking",
            "Pitta": "Sharp, analytical, organized, precise memory",
            "Kapha": "Methodical learner with strong long-term retention",
        },
    },
    {
        "id": "hydration_thirst",
        "domain": "Metabolism",
        "weight": 0.9,
        "question": "How often do you feel thirsty or perspire?",
        "options": {
            "Vata": "Variable thirst; minimal perspiration",
            "Pitta": "Frequent thirst; sweats easily and noticeably",
            "Kapha": "Low thirst; moderate perspiration with activity",
        },
    },
    {
        "id": "joint_flexibility",
        "domain": "Musculoskeletal",
        "weight": 1.0,
        "question": "How do your joints and muscles feel normally?",
        "options": {
            "Vata": "Thin joints, occasional cracking/popping or stiffness",
            "Pitta": "Flexible, warm joints with good muscle tone",
            "Kapha": "Well-lubricated, sturdy, broad joints",
        },
    },
    {
        "id": "bowel_pattern",
        "domain": "Gut Motility",
        "weight": 1.2,
        "question": "Which describes your typical bowel pattern?",
        "options": {
            "Vata": "Dry, hard, or infrequent; tends toward constipation",
            "Pitta": "Regular to frequent (2+ times/day), tends toward loose",
            "Kapha": "Regular, heavy, slow morning elimination",
        },
    },
    {
        "id": "hair_nails",
        "domain": "Tissue Quality",
        "weight": 0.8,
        "question": "What are your hair and nails naturally like?",
        "options": {
            "Vata": "Dry, frizzy hair; brittle nails",
            "Pitta": "Fine hair, early graying or thinning; flexible pink nails",
            "Kapha": "Thick, lustrous hair; strong smooth nails",
        },
    },
]

QUESTION_WEIGHTS = {q["id"]: q["weight"] for q in DOSHA_QUESTIONS}

# Classical dosha-pacifying diet principles — unlocked ONLY after real assessment
DOSHA_GENERAL_GUIDANCE: Dict[str, Dict[str, Any]] = {
    "Vata": {
        "note": "Classical Vata-pacifying nutrition tailored to your assessed constitution.",
        "favor": [
            "Warm, cooked, moist, lightly spiced meals (soups, stews, khichdi, cooked oats)",
            "Sweet, sour, and naturally grounding tastes; healthy fats like ghee, sesame, almonds",
            "Consistent meal timings and warm herbal teas (ashwagandha, chamomile, ginger)",
        ],
        "limit": [
            "Cold, dry, raw salads and iced drinks",
            "Excess caffeine and irregular fasting/skipping meals",
        ],
    },
    "Pitta": {
        "note": "Classical Pitta-pacifying nutrition tailored to your assessed constitution.",
        "favor": [
            "Cooling or room-temperature fresh foods (cucumber, coconut water, leafy greens, sweet fruits)",
            "Sweet, bitter, and astringent tastes; cooling herbs like brahmi, coriander, fennel",
            "Balanced hydration and non-spicy whole grain meals",
        ],
        "limit": [
            "Excess chili, fried, fermented, sour, or heavily salted foods",
            "Excess caffeine, alcohol, and skipping midday meals",
        ],
    },
    "Kapha": {
        "note": "Classical Kapha-pacifying nutrition tailored to your assessed constitution.",
        "favor": [
            "Light, warm, dry, fiber-rich meals with stimulating spices (ginger, black pepper, turmeric)",
            "Pungent, bitter, and astringent tastes; legumes, millets, leafy greens",
            "Smaller mindful portions and brisk morning movement before breakfast",
        ],
        "limit": [
            "Heavy, oily, deep-fried, sugary, and cold dairy foods",
            "Overeating and late-night heavy dinners",
        ],
    },
}


def calculate_dosha_assessment(payload: DoshaAssessmentRequest) -> Dict[str, Any]:
    """
    Computes weighted Vata/Pitta/Kapha percentages, BMI, and clinical wellness indices
    from structured assessment responses and biometrics.
    """
    scores = {"Vata": 0.0, "Pitta": 0.0, "Kapha": 0.0}
    for ans in payload.answers:
        choice = ans.selected_dosha.strip().capitalize()
        if choice not in scores:
            raise ValueError(f"Invalid dosha selection '{ans.selected_dosha}' for {ans.question_id}")
        weight = QUESTION_WEIGHTS.get(ans.question_id, 1.0)
        scores[choice] += weight

    total = sum(scores.values()) or 1.0
    vata_pct = round((scores["Vata"] / total) * 100.0, 1)
    pitta_pct = round((scores["Pitta"] / total) * 100.0, 1)
    kapha_pct = round(100.0 - vata_pct - pitta_pct, 1)

    ordered = sorted(
        [("Vata", vata_pct), ("Pitta", pitta_pct), ("Kapha", kapha_pct)],
        key=lambda x: x[1],
        reverse=True,
    )
    if ordered[0][1] - ordered[1][1] <= 5.0:
        dominant_dosha = f"{ordered[0][0]}-{ordered[1][0]}"
    else:
        dominant_dosha = ordered[0][0]
    primary_dosha = ordered[0][0]

    height_m = payload.height_cm / 100.0
    bmi = round(payload.weight_kg / (height_m * height_m), 2)

    # Sleep score (optimal 7-8.5 hrs -> 100)
    sleep_diff = abs(payload.sleep_hours - 7.5)
    sleep_score = round(max(20.0, min(100.0, 100.0 - sleep_diff * 18.0)), 1)

    # Nutrition score from self-reported diet quality + BMI alignment
    bmi_penalty = 0.0
    if bmi < 18.5:
        bmi_penalty = (18.5 - bmi) * 4.0
    elif bmi > 24.9:
        bmi_penalty = min(25.0, (bmi - 24.9) * 3.0)
    nutrition_score = round(
        max(25.0, min(100.0, payload.diet_quality_rating * 10.0 - bmi_penalty)),
        1,
    )

    # Stress & disease risk score (lower risk is better)
    stress_factor = payload.stress_rating * 4.5
    condition_factor = 15.0 if (payload.chronic_conditions and payload.chronic_conditions.strip()) else 0.0
    disease_risk_score = round(
        max(5.0, min(95.0, 10.0 + stress_factor + bmi_penalty + condition_factor)),
        1,
    )

    health_score = int(
        round(
            max(
                20.0,
                min(
                    100.0,
                    (sleep_score * 0.3) + (nutrition_score * 0.4) + ((100.0 - disease_risk_score) * 0.3),
                ),
            )
        )
    )

    if payload.stress_rating >= 7:
        stress_level = "High"
    elif payload.stress_rating >= 4:
        stress_level = "Moderate"
    else:
        stress_level = "Low"

    return {
        "vata_percentage": vata_pct,
        "pitta_percentage": pitta_pct,
        "kapha_percentage": kapha_pct,
        "dominant_dosha": dominant_dosha,
        "primary_dosha": primary_dosha,
        "bmi": bmi,
        "sleep_score": sleep_score,
        "nutrition_score": nutrition_score,
        "disease_risk_score": disease_risk_score,
        "health_score": health_score,
        "stress_level": stress_level,
        "dosha_diet_guidance": DOSHA_GENERAL_GUIDANCE.get(primary_dosha),
    }
