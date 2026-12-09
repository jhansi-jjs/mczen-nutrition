from typing import Dict, List, Optional
from sqlalchemy.orm import Session
from models import FoodGuidance, PatientProfile, Product
from schemas import RegimenItem
from services.dosha_service import DOSHA_GENERAL_GUIDANCE
from services.safety_service import evaluate_product_safety


def build_care_plan(
    db: Session,
    health_goals: List[str],
    profile: Optional[PatientProfile],
) -> Dict[str, object]:
    """
    Constructs a personalized 30-day clinical nutrition & McZEN formulation plan
    from requested health goals, patient safety screening, and assessed Dosha (if available).
    """
    normalized_goals = [g.strip().lower().replace(" ", "_") for g in health_goals if g.strip()]
    all_products = db.query(Product).all()
    all_food = db.query(FoodGuidance).all()

    matched_products: List[Product] = []
    for p in all_products:
        tags_blob = f"{p.health_tags or ''} {p.category or ''} {p.benefits or ''}".lower()
        if any(g in tags_blob or g.replace("_", " ") in tags_blob for g in normalized_goals):
            matched_products.append(p)

    if not matched_products:
        matched_products = all_products[:3]

    slots = ["Morning (After Breakfast)", "Afternoon (With Lunch)", "Evening / Bedtime"]
    regimen: List[RegimenItem] = []

    for idx, prod in enumerate(matched_products[:4]):
        safety = evaluate_product_safety(prod, profile)
        dosage_text = prod.usage or prod.dosage or "As directed by healthcare practitioner"
        slot = slots[idx % len(slots)]
        if "sleep" in (prod.health_tags or "").lower() or "coffee" in prod.name.lower():
            slot = "Morning (With Water)" if "coffee" in prod.name.lower() else "Evening / Bedtime"

        regimen.append(
            RegimenItem(
                time_of_day=slot,
                product_name=prod.name,
                category=prod.category,
                dosage=dosage_text,
                safety_status=safety.severity,
                safety_note=safety.reason,
            )
        )

    foods_favor: List[str] = []
    foods_limit: List[str] = []
    for fg in all_food:
        if fg.health_tag.lower() in normalized_goals or any(g in fg.health_tag.lower() for g in normalized_goals):
            if fg.foods_to_favor:
                foods_favor.extend([x.strip() for x in fg.foods_to_favor.split(";") if x.strip()])
            if fg.foods_to_limit:
                foods_limit.extend([x.strip() for x in fg.foods_to_limit.split(";") if x.strip()])

    # Only include Dosha diet principles if the patient actually has a completed Dosha assessment
    if profile and profile.dosha and profile.vata_percentage is not None:
        primary_dosha = profile.dosha.split("-")[0]
        dosha_guide = DOSHA_GENERAL_GUIDANCE.get(primary_dosha)
        if dosha_guide:
            foods_favor.extend(dosha_guide["favor"])
            foods_limit.extend(dosha_guide["limit"])

    # Deduplicate preserving order
    favor_unique = list(dict.fromkeys(foods_favor))[:8]
    limit_unique = list(dict.fromkeys(foods_limit))[:6]

    if not favor_unique:
        favor_unique = [
            "Fresh seasonal vegetables and whole grains",
            "Adequate hydration (2-2.5L warm or room-temperature water daily)",
            "Balanced protein + fiber at each meal",
        ]
    if not limit_unique:
        limit_unique = [
            "Ultra-processed snack foods and refined sugars",
            "Late-night heavy or fried meals",
        ]

    lifestyle_parts = [
        "Maintain consistent sleep/wake schedule and 20-30 minutes of moderate daily movement.",
        "Review any CAUTION or CONTRAINDICATED flags with your clinician before starting supplements.",
    ]
    if profile and profile.dosha and profile.vata_percentage is not None:
        lifestyle_parts.insert(0, f"Constitutionally aligned for assessed {profile.dosha} Dosha balance.")

    return {
        "goal_tags": normalized_goals,
        "regimen": [r.model_dump() for r in regimen],
        "dietary_plan": {"foods_to_favor": favor_unique, "foods_to_limit": limit_unique},
        "lifestyle_notes": " ".join(lifestyle_parts),
    }
