from typing import Dict, List, Optional
from sqlalchemy.orm import Session

from core.ai import get_embedding
from models import FoodGuidance, PatientProfile, PharmacyProduct, Product
from schemas import RegimenItem
from services.dosha_service import DOSHA_GENERAL_GUIDANCE
from services.exercise_service import build_exercises_and_regimen
from services.safety_service import evaluate_product_safety
from services.vector_service import rank_by_goals_and_similarity, search_food_guidance


def build_care_plan(
    db: Session,
    health_goals: List[str],
    profile: Optional[PatientProfile],
) -> Dict[str, object]:
    """
    Constructs a personalized 30-day clinical nutrition, company & pharmacy regimen,
    and exercise plan dynamically from Product, PharmacyProduct, and FoodGuidance DBs.
    """
    normalized_goals = [g.strip().lower().replace(" ", "_") for g in health_goals if g.strip()]
    goals_query = " ".join(g.replace("_", " ") for g in normalized_goals) or "general wellness"
    q_vec = get_embedding(goals_query, allow_offline_fallback=True)

    all_products = db.query(Product).all()
    all_pharmacy = db.query(PharmacyProduct).all()
    all_food = db.query(FoodGuidance).all()

    company_limit = min(6, max(4, len(normalized_goals)))
    ranked_products = rank_by_goals_and_similarity(
        all_products,
        normalized_goals,
        q_vec,
        limit=company_limit,
        text_fields_fn=lambda p: f"{p.health_tags or ''} {p.category or ''} {p.benefits or ''} {p.why_to_use or ''}",
    )
    matched_products: List[Product] = [p for p, _ in ranked_products]

    slots = ["Morning (After Breakfast)", "Afternoon (With Lunch)", "Evening / Bedtime"]
    regimen: List[RegimenItem] = []

    for idx, prod in enumerate(matched_products):
        safety = evaluate_product_safety(prod, profile, db=db)
        dosage_text = prod.usage or prod.dosage or "As directed by healthcare practitioner"
        slot = slots[idx % len(slots)]
        if "sleep" in (prod.health_tags or "").lower() or "coffee" in prod.name.lower():
            slot = "Morning (With Water)" if "coffee" in prod.name.lower() else "Evening / Bedtime"

        regimen.append(
            RegimenItem(
                time_of_day=slot,
                product_name=prod.name,
                source="COMPANY_CATALOG",
                prescription_required=False,
                category=prod.category,
                dosage=dosage_text,
                safety_status=safety.severity,
                safety_note=safety.reason,
            )
        )

    # Match Pharmacy Medicines / OTC Supplements dynamically across all added goals
    pharmacy_limit = min(8, max(4, len(normalized_goals) + 1))
    ranked_pharmacy = rank_by_goals_and_similarity(
        all_pharmacy,
        normalized_goals,
        q_vec,
        limit=pharmacy_limit,
        text_fields_fn=lambda pp: f"{pp.health_tags or ''} {pp.category or ''} {pp.drug_class or ''} {pp.why_to_use or ''}",
    )
    matched_pharmacy: List[PharmacyProduct] = [pp for pp, _ in ranked_pharmacy]

    pharmacy_regimen: List[RegimenItem] = []
    for pp in matched_pharmacy:
        pp_alert = evaluate_product_safety(pp, profile, db=db)
        src_attribution = f" Source: {pp.source_database}." if pp.source_database else ""
        comb_note = pp_alert.reason if pp_alert.severity != "SAFE" else ((pp.warnings or "") + src_attribution)
        pharmacy_regimen.append(
            RegimenItem(
                time_of_day="As Scheduled / With Meals",
                product_name=pp.name,
                source="PHARMACY_RX" if pp.prescription_required else "PHARMACY_OTC",
                prescription_required=bool(pp.prescription_required),
                category=pp.drug_class or pp.category,
                dosage=pp.typical_regimen or "Verify dosing with pharmacist or physician",
                safety_status="CONTRAINDICATED" if pp_alert.severity == "CONTRAINDICATED" else ("CAUTION" if pp.prescription_required or pp_alert.severity == "CAUTION" else "SAFE"),
                safety_note=comb_note.strip(),
            )
        )

    foods_favor: List[str] = []
    foods_limit: List[str] = []
    matched_foods = [
        fg
        for fg in all_food
        if fg.health_tag.lower() in normalized_goals or any(g in fg.health_tag.lower() for g in normalized_goals)
    ]
    if not matched_foods:
        matched_foods = [fg for fg, _ in search_food_guidance(db, q_vec, limit=2)]

    for fg in matched_foods:
        if fg.foods_to_favor:
            foods_favor.extend([x.strip() for x in fg.foods_to_favor.split(";") if x.strip()])
        if fg.foods_to_limit:
            foods_limit.extend([x.strip() for x in fg.foods_to_limit.split(";") if x.strip()])

    if profile and profile.dosha and profile.vata_percentage is not None:
        primary_dosha = profile.dosha.split("-")[0]
        dosha_guide = DOSHA_GENERAL_GUIDANCE.get(primary_dosha)
        if dosha_guide:
            foods_favor.extend(dosha_guide["favor"])
            foods_limit.extend(dosha_guide["limit"])

    favor_unique = list(dict.fromkeys(foods_favor))[:8]
    limit_unique = list(dict.fromkeys(foods_limit))[:6]

    exercises, _ = build_exercises_and_regimen(
        tags=normalized_goals,
        triage_level="ROUTINE_WELLNESS",
        profile=profile,
        company_names=[r.product_name for r in regimen],
        pharmacy_names=[r.product_name for r in pharmacy_regimen],
    )

    lifestyle_parts = [
        "Review any CAUTION, CONTRAINDICATED, or Prescription (Rx) flags with your licensed physician before starting.",
    ]
    if profile and profile.dosha and profile.vata_percentage is not None:
        lifestyle_parts.insert(0, f"Constitutionally aligned for assessed {profile.dosha} Dosha balance.")

    return {
        "goal_tags": normalized_goals,
        "regimen": [r.model_dump() for r in regimen],
        "pharmacy_regimen": [r.model_dump() for r in pharmacy_regimen],
        "dietary_plan": {"foods_to_favor": favor_unique, "foods_to_limit": limit_unique},
        "recommended_exercises": [e.model_dump() for e in exercises],
        "lifestyle_notes": " ".join(lifestyle_parts),
    }
