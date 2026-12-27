import json
from typing import Dict, List, Optional
from sqlalchemy.orm import Session

from core.ai import get_embedding
from models import FoodGuidance, LabReport, PatientProfile, PharmacyProduct, Product, SkinHairSupplementProduct
from schemas import RegimenItem, SkinHairRoutineItem
from services.dosha_service import DOSHA_GENERAL_GUIDANCE
from services.exercise_service import build_exercises_and_regimen
from services.safety_service import evaluate_product_safety, evaluate_skin_hair_item_safety
from services.vector_service import rank_by_goals_and_similarity, search_food_guidance


def _build_skin_hair_routine(
    db: Session,
    normalized_goals: List[str],
    profile: Optional[PatientProfile],
    patient_labs: Optional[List[LabReport]],
) -> List[SkinHairRoutineItem]:
    """
    Constructs an AM/PM Skincare, Hair & Scalp, and Oral Supplement routine
    from the verified 540+ SkinHairSupplementProduct database.
    Respects pregnancy/lactation exclusions, pediatric restrictions, sensitive-skin fragrance blocks,
    and Levothyroxine/Biotin timing warnings.
    """
    items = db.query(SkinHairSupplementProduct).all()
    if not items:
        return []

    profile_hints = " ".join(
        filter(
            None,
            [
                " ".join(g.replace("_", " ") for g in normalized_goals),
                profile.skin_type if profile else None,
                profile.skin_concerns if profile else None,
                profile.hair_scalp_concerns if profile else None,
                profile.current_supplements if profile else None,
                profile.dosha if profile else None,
            ],
        )
    )
    query_vec = get_embedding(profile_hints or "gentle skincare hair supplement", allow_offline_fallback=True)
    ranked = rank_by_goals_and_similarity(
        items,
        normalized_goals,
        query_vec,
        limit=60,
        text_fields_fn=lambda it: f"{it.brand} {it.product_name} {it.category} {it.sub_category or ''} {it.key_active_ingredients_json or ''} {it.suitable_for or ''}",
    )

    routine: List[SkinHairRoutineItem] = []
    chosen_ids = set()

    def _pick(cat: str, timing_keywords: tuple, fallback_slot: str):
        # Prefer SAFE pharmacy-grade or gentle matches first; NEVER auto-select CONTRAINDICATED
        caution_candidate = None
        for it, _ in ranked:
            if it.id in chosen_ids or it.category != cat:
                continue
            timing_lower = (it.usage_timing or "").lower()
            sub_lower = (it.sub_category or "").lower()
            if timing_keywords and not any(k in timing_lower or k in sub_lower for k in timing_keywords):
                continue
            alert = evaluate_skin_hair_item_safety(db, it, profile, lab_reports=patient_labs)
            if alert.severity == "CONTRAINDICATED":
                continue
            try:
                actives = json.loads(it.key_active_ingredients_json or "[]")
            except Exception:
                actives = []
            entry = SkinHairRoutineItem(
                slot=fallback_slot,
                brand=it.brand,
                product_name=it.product_name,
                form_factor=it.form_factor,
                key_active_ingredients=actives,
                usage_timing=it.usage_timing,
                safety_status=alert.severity,
                safety_note=alert.reason,
            )
            if alert.severity == "SAFE":
                chosen_ids.add(it.id)
                return entry
            if caution_candidate is None:
                caution_candidate = (it.id, entry)
        if caution_candidate is not None:
            chosen_ids.add(caution_candidate[0])
            return caution_candidate[1]
        return None

    am_cleanser = _pick("skin", ("cleanser", "sunscreen", "am"), "AM Skincare")
    am_spf = _pick("skin", ("sunscreen", "spf"), "AM Skincare")
    pm_care = _pick("skin", ("pm", "moisturizer", "serum", "cream"), "PM Skincare")
    hair_care = _pick("hair", ("shampoo", "serum", "conditioner", "scalp"), "Hair & Scalp")
    supp_care = _pick("supplement", ("with meals", "morning", "night", "vitamin", "biotin", "iron", "omega", "tablet"), "Oral Supplement")

    for candidate in (am_cleanser, am_spf, pm_care, hair_care, supp_care):
        if candidate is not None:
            routine.append(candidate)

    return routine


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

    patient_labs = (
        db.query(LabReport)
        .filter(LabReport.patient_id == profile.id)
        .order_by(LabReport.created_at.desc())
        .limit(5)
        .all()
        if profile is not None
        else []
    )
    skin_hair_routine = _build_skin_hair_routine(db, normalized_goals, profile, patient_labs)

    return {
        "goal_tags": normalized_goals,
        "regimen": [r.model_dump() for r in regimen],
        "pharmacy_regimen": [r.model_dump() for r in pharmacy_regimen],
        "skin_hair_routine": [s.model_dump() for s in skin_hair_routine],
        "dietary_plan": {"foods_to_favor": favor_unique, "foods_to_limit": limit_unique},
        "recommended_exercises": [e.model_dump() for e in exercises],
        "lifestyle_notes": " ".join(lifestyle_parts),
    }
