from typing import List, Optional, Tuple
from models import PatientProfile
from schemas import DailyRegimenStep, ExerciseRecommendation

EXERCISE_PLAYBOOK = {
    "stress": ExerciseRecommendation(
        name="Nadi Shodhana (Alternate Nostril Breathing) + Restorative Yoga",
        duration="20 minutes",
        frequency="Daily (Morning or Evening)",
        intensity="Low / Restorative",
        why_it_helps="Lowers sympathetic cortisol overdrive, balances heart-rate variability, and improves sleep latency.",
        precaution="Avoid breath-holding if dizzy or pregnant.",
    ),
    "sleep_support": ExerciseRecommendation(
        name="Evening Legs-Up-The-Wall + Diaphragmatic Breathing",
        duration="15 minutes",
        frequency="Nightly 45 min before sleep",
        intensity="Very Low",
        why_it_helps="Activates parasympathetic vagal tone to transition cleanly into deep sleep.",
        precaution="Skip heavy cardio within 3 hours of bedtime.",
    ),
    "gut_health": ExerciseRecommendation(
        name="Post-Meal Gentle Walk (Shatapavali) + Pawanmuktasana (Wind-Relieving Pose)",
        duration="15–20 minutes",
        frequency="After lunch and dinner",
        intensity="Low",
        why_it_helps="Stimulates peristalsis, reduces post-meal gas/bloating, and improves glycemic clearance.",
        precaution="Keep walking pace gentle right after eating; avoid vigorous abdominal crunches.",
    ),
    "weight_management": ExerciseRecommendation(
        name="Zone-2 Brisk Walking / Cycling + Progressive Resistance Training",
        duration="35–45 minutes",
        frequency="5 days/week (3 cardio + 2 strength)",
        intensity="Moderate",
        why_it_helps="Increases GLUT4 insulin sensitivity, preserves lean muscle mass, and improves lipid metabolism.",
        precaution="Warm up 5 minutes; monitor hydration and knee/joint comfort.",
    ),
    "hormonal_balance": ExerciseRecommendation(
        name="Low-Impact Strength Training + Pelvic Mobility Flow",
        duration="30–40 minutes",
        frequency="4–5 days/week",
        intensity="Moderate",
        why_it_helps="Improves ovarian/metabolic insulin sensitivity in PCOS and balances stress hormones without cortisol spikes.",
        precaution="Avoid excessive high-intensity overtraining if fatigued or experiencing irregular cycles.",
    ),
    "bone_health": ExerciseRecommendation(
        name="Weight-Bearing Resistance & Balance Training + Morning Sunlight Walk",
        duration="25–30 minutes",
        frequency="4 days/week",
        intensity="Low to Moderate",
        why_it_helps="Mechanical loading stimulates osteoblast bone mineral density while morning sun aids endogenous Vitamin D3.",
        precaution="Avoid high-impact jumping or spinal flexion if osteopenia/osteoporosis is suspected.",
    ),
    "menopause": ExerciseRecommendation(
        name="Resistance Bands + Cool-Environment Brisk Walking + Tai Chi",
        duration="30 minutes",
        frequency="4–5 days/week",
        intensity="Low to Moderate",
        why_it_helps="Supports bone density, eases hot-flash thermoregulation, and preserves lean muscle mass.",
        precaution="Exercise in a cool ventilated room and hydrate well.",
    ),
    "energy": ExerciseRecommendation(
        name="Morning Mobility + Light Aerobic Intervals",
        duration="20–25 minutes",
        frequency="Daily",
        intensity="Low to Moderate",
        why_it_helps="Enhances mitochondrial oxygen utilization and daytime alertness without caffeine crashes.",
        precaution="Pause immediately if breathless or dizzy (especially if hemoglobin/B12 is low).",
    ),
    "immunity": ExerciseRecommendation(
        name="Moderate Outdoor Walk + Deep Thoracic Breathing",
        duration="25 minutes",
        frequency="5 days/week",
        intensity="Low to Moderate",
        why_it_helps="Supports lymphatic circulation and mucosal immune surveillance without overexertion.",
        precaution="Rest completely if febrile or acutely ill.",
    ),
    "heart_health": ExerciseRecommendation(
        name="Brisk Aerobic Cardio Walk (Zone 2) + Light Mobility",
        duration="30–40 minutes",
        frequency="5 days/week (150 min/week)",
        intensity="Moderate",
        why_it_helps="Improves HDL/LDL lipid ratio, arterial endothelial nitric oxide, and resting blood pressure.",
        precaution="Stop immediately if chest tightness, dizziness, or unusual shortness of breath occurs.",
    ),
    "detox": ExerciseRecommendation(
        name="Morning Kapalabhati (Gentle Pace) + Twisting Yoga + Sweating Walk",
        duration="25–30 minutes",
        frequency="Daily",
        intensity="Low to Moderate",
        why_it_helps="Stimulates abdominal lymphatic drainage, hepatic portal circulation, and bowel motility.",
        precaution="Avoid forceful Kapalabhati if pregnant, hypertensive, or recovering from abdominal surgery.",
    ),
    "skin_hair": ExerciseRecommendation(
        name="Scalp-Circulation Inversion Yoga (Adho Mukha) + Brisk Outdoor Walk",
        duration="20–25 minutes",
        frequency="5 days/week",
        intensity="Low to Moderate",
        why_it_helps="Boosts microvascular scalp perfusion, reduces oxidative stress, and lowers cortisol shedding triggers.",
        precaution="Rinse sweat promptly after exercise; avoid inversions with uncontrolled glaucoma/BP.",
    ),
    "pain_inflammation": ExerciseRecommendation(
        name="Low-Impact Joint Mobility Flow + Gentle Swimming / Cycling",
        duration="20–30 minutes",
        frequency="4–5 days/week",
        intensity="Low",
        why_it_helps="Lubricates synovial joint cartilage and lowers systemic inflammatory cytokines without joint impact.",
        precaution="Stop any movement causing sharp or radiating joint pain.",
    ),
}

EXERCISE_TAG_ALIASES = {
    "weight_loss": "weight_management",
    "fat_burning": "weight_management",
    "metabolism": "weight_management",
    "digestion": "gut_health",
    "bloating": "gut_health",
    "ibs": "gut_health",
    "constipation": "gut_health",
    "acidity": "gut_health",
    "pcos": "hormonal_balance",
    "pcod": "hormonal_balance",
    "liver_health": "detox",
    "sleep": "sleep_support",
    "anxiety": "stress",
    "focus": "stress",
    "anemia": "energy",
    "ldl": "heart_health",
    "allergy": "immunity",
    "respiratory": "immunity",
}


def build_exercises_and_regimen(
    tags: List[str],
    triage_level: str,
    profile: Optional[PatientProfile],
    company_names: List[str],
    pharmacy_names: List[str],
) -> Tuple[List[ExerciseRecommendation], List[DailyRegimenStep]]:
    """
    Dynamically builds condition-specific exercises and a structured daily regimen
    while enforcing strict medical safety when URGENT_DOCTOR_REQUIRED is active.
    """
    if triage_level == "URGENT_DOCTOR_REQUIRED":
        exercises = [
            ExerciseRecommendation(
                name="Gentle Diaphragmatic Breathing & Short Indoor Walks Only",
                duration="10–15 minutes",
                frequency="As tolerated",
                intensity="Very Low (Medical Clearance Pending)",
                why_it_helps="Maintains gentle circulation and reduces diagnostic anxiety without straining cardiovascular or hematologic reserves.",
                precaution="HOLD vigorous exercise until your physician/oncologist completes diagnostic workup and clears physical exertion.",
            )
        ]
    else:
        exercises = []
        seen = set()
        for tag in tags:
            norm = tag.strip().lower().replace(" ", "_")
            mapped_key = EXERCISE_TAG_ALIASES.get(norm, norm)
            ex = EXERCISE_PLAYBOOK.get(mapped_key)
            if ex and ex.name not in seen:
                seen.add(ex.name)
                exercises.append(ex)
        if not exercises:
            exercises.append(EXERCISE_PLAYBOOK["immunity"])

    dosha_note = (
        f"Aligned with {profile.dosha} Dosha"
        if profile and profile.dosha and profile.vata_percentage is not None
        else "General Clinical Routine"
    )
    comp_text = ", ".join(company_names[:2]) if company_names else "clinician-approved support"
    pharm_text = ", ".join(pharmacy_names[:2]) if pharmacy_names else "as verified with pharmacist/doctor"

    regimen = [
        DailyRegimenStep(
            time_of_day="Morning (6:30–8:30 AM)",
            action="Hydration, Movement & Baseline Support",
            details=f"Warm water hydration + {exercises[0].name} ({exercises[0].duration}). Morning formulations if cleared: {comp_text}.",
        ),
        DailyRegimenStep(
            time_of_day="Midday (12:30–2:00 PM)",
            action="Balanced Whole-Food Meal & Post-Meal Walk",
            details=f"{dosha_note}: eat main balanced meal calmly, followed by 10–15 min gentle walking; pharmacy options ({pharm_text}) taken strictly per label/doctor timing.",
        ),
        DailyRegimenStep(
            time_of_day="Evening (5:30–8:00 PM)",
            action="Light Dinner & Stress Wind-Down",
            details="Light cooked dinner at least 2.5 hours before sleep; avoid heavy fried food and late caffeine.",
        ),
        DailyRegimenStep(
            time_of_day="Bedtime (9:30–10:30 PM)",
            action="Restorative Sleep & Escalation Check",
            details=(
                "Urgent specialist appointment scheduled before starting any self-treatment."
                if triage_level == "URGENT_DOCTOR_REQUIRED"
                else "Digital screen off 30 min prior + 10 min slow breathing for overnight recovery."
            ),
        ),
    ]

    return exercises[:3], regimen
