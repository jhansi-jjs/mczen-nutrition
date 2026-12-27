import json
from typing import List, Optional, Tuple
from sqlalchemy.orm import Session
from models import LabReport, PatientProfile, Product, SafetyRule, SkinHairSupplementProduct
from schemas import SafetyAlert


def _severity_rank(sev: str) -> int:
    return {"SAFE": 0, "CAUTION": 1, "CONTRAINDICATED": 2}.get(sev.upper(), 0)


def _profile_sensitivity_blob(profile: Optional[PatientProfile]) -> str:
    if profile is None:
        return ""
    return " ".join(
        filter(
            None,
            [
                profile.allergies,
                profile.skin_type,
                profile.skin_concerns,
                profile.hair_scalp_concerns,
                profile.dosha,
            ],
        )
    ).lower()


def _rule_matches_profile(rule: SafetyRule, profile: Optional[PatientProfile], context_text: str) -> bool:
    cat = (rule.rule_category or "").upper()
    triggers = [t.strip().lower() for t in (rule.trigger_keyword or "").split(",") if t.strip()]
    ctx_lower = (context_text or "").lower()

    if cat == "SKIN_LAYERING":
        return (
            ("retinol" in ctx_lower or "retinoid" in ctx_lower or "tretinoin" in ctx_lower or "adapalene" in ctx_lower)
            and any(k in ctx_lower for k in ("glycolic", "salicylic", "bha", "aha", "benzoyl peroxide", "exfoliant"))
        )

    if profile is None:
        if cat == "UPPER_LIMIT":
            return any(t in ctx_lower for t in triggers)
        return cat == "ONCOLOGY" and any(k in ctx_lower for k in triggers)

    if cat == "PREGNANCY_LACTATION":
        return bool(profile.is_pregnant_or_nursing)
    if cat in ("PEDIATRIC_AGE", "GERIATRIC_AGE"):
        if profile.age is None:
            return False
        lo = rule.min_age if rule.min_age is not None else 0
        hi = rule.max_age if rule.max_age is not None else 150
        return lo <= profile.age <= hi
    if cat == "CAFFEINE":
        return bool(profile.caffeine_sensitive)
    if cat == "ALLERGEN":
        allergy_blob = _profile_sensitivity_blob(profile)
        return any(t in allergy_blob for t in triggers)
    if cat == "HERB_DRUG_INTERACTION":
        med_blob = " ".join(
            filter(None, [profile.current_medications, profile.chronic_conditions, profile.current_supplements, ctx_lower])
        ).lower()
        return any(t in med_blob for t in triggers)
    if cat == "UPPER_LIMIT":
        upper_blob = " ".join(filter(None, [profile.current_supplements, profile.skin_concerns, profile.hair_scalp_concerns, ctx_lower])).lower()
        return any(t in upper_blob for t in triggers) or (profile.age is not None and profile.age >= 18)
    if cat in ("ORGAN_CONCERN", "ONCOLOGY"):
        cond_blob = " ".join(filter(None, [profile.chronic_conditions, profile.current_medications, ctx_lower])).lower()
        return any(t in cond_blob for t in triggers)
    return False


def _detect_layering_conflicts(text_blob: str) -> Optional[SafetyAlert]:
    blob = (text_blob or "").lower()
    has_retinoid = any(k in blob for k in ("retinol", "retinoid", "retinaldehyde", "tretinoin", "adapalene"))
    has_exfoliant = any(k in blob for k in ("glycolic", "salicylic", "lactic acid", "mandelic", "aha", "bha", "benzoyl peroxide"))
    if has_retinoid and has_exfoliant:
        return SafetyAlert(
            product_name="Active Layering Conflict (Retinoid + Exfoliant/BPO)",
            severity="CAUTION",
            reason="Layering Retinol/Retinoids in the same AM or PM step with AHA/BHA acids or Benzoyl Peroxide causes barrier burn and active degradation.",
            rule_code="SKIN_LAYERING_RETINOL_EXFOLIANTS",
            alternative_suggestion="Alternate on separate PM nights (Exfoliating Acid Mon/Thu; Retinoid Tue/Fri) and follow with Ceramide Barrier Cream.",
        )
    return None


def evaluate_query_safety_gate(
    db: Session,
    query_or_substance: str,
    profile: Optional[PatientProfile],
) -> Tuple[str, bool, List[SafetyAlert]]:
    """
    Deterministic Relational Safety Gate executed FIRST before invoking any LLM.
    Evaluates all active rows in `safety_rules` against patient profile + user query
    (covering Ayurveda, Food, Skin/Hair actives, Pharmacy Dermocosmetics, and Oral Supplements).
    Returns (overall_status, blocked_bool, alerts).
    """
    q_lower = (query_or_substance or "").lower()
    combined_ctx = q_lower
    if profile is not None and profile.current_supplements:
        combined_ctx = f"{q_lower} {(profile.current_supplements or '').lower()}"

    rules = db.query(SafetyRule).filter(SafetyRule.is_active.is_(True)).all()
    matched_alerts: List[SafetyAlert] = []
    highest = "SAFE"

    for rule in rules:
        if not _rule_matches_profile(rule, profile, combined_ctx):
            continue
        patterns = [p.strip().lower() for p in (rule.substance_pattern or "").split(",") if p.strip()]
        hit_substance = next((pat for pat in patterns if pat in q_lower), None)
        if hit_substance:
            if _severity_rank(rule.severity) > _severity_rank(highest):
                highest = rule.severity
            matched_alerts.append(
                SafetyAlert(
                    product_name=hit_substance.title(),
                    severity=rule.severity,
                    reason=rule.clinical_rationale,
                    rule_code=rule.rule_code,
                    alternative_suggestion=rule.alternative_suggestion,
                )
            )

    layering_alert = _detect_layering_conflicts(q_lower)
    if layering_alert is not None and not any(a.rule_code == layering_alert.rule_code for a in matched_alerts):
        if _severity_rank(layering_alert.severity) > _severity_rank(highest):
            highest = layering_alert.severity
        matched_alerts.append(layering_alert)

    if not matched_alerts and profile is not None:
        if profile.allergies:
            for alg in [a.strip().lower() for a in profile.allergies.split(",") if a.strip()]:
                if alg in q_lower:
                    highest = "CONTRAINDICATED"
                    matched_alerts.append(
                        SafetyAlert(
                            product_name=alg.title(),
                            severity="CONTRAINDICATED",
                            reason=f"Query references recorded patient allergen '{alg}'.",
                            rule_code="PROFILE_ALLERGEN_DIRECT",
                            alternative_suggestion="Avoid all preparations containing this allergen.",
                        )
                    )

    blocked = highest == "CONTRAINDICATED"
    return highest, blocked, matched_alerts


def screen_patient_clinical_risks(
    db: Session,
    profile: PatientProfile,
) -> List[SafetyAlert]:
    """
    Returns active patient-level deterministic safety rules triggered by the patient's
    age, pregnancy/nursing, caffeine sensitivity, allergies, medications, and conditions.
    """
    rules = db.query(SafetyRule).filter(SafetyRule.is_active.is_(True)).all()
    alerts: List[SafetyAlert] = []
    for rule in rules:
        if _rule_matches_profile(rule, profile, ""):
            alerts.append(
                SafetyAlert(
                    product_name=rule.rule_category.replace("_", " ").title(),
                    severity=rule.severity,
                    reason=f"{rule.clinical_rationale} (Watch substances: {rule.substance_pattern})",
                    rule_code=rule.rule_code,
                    alternative_suggestion=rule.alternative_suggestion,
                )
            )
    return alerts


def evaluate_product_safety(
    product: Product,
    profile: Optional[PatientProfile],
    oncology_context: Optional[str] = None,
    db: Optional[Session] = None,
) -> SafetyAlert:
    """
    Deterministic clinical safety & contraindication screener for any formulation/product.
    Combines relational SafetyRule checks (when db passed) + explicit safety baseline.
    """
    text_blob = " ".join(
        filter(
            None,
            [
                product.name,
                getattr(product, "generic_name", None),
                product.category,
                getattr(product, "ingredients", None) or getattr(product, "active_ingredients", None),
                product.warnings,
                getattr(product, "side_effects", None),
            ],
        )
    ).lower()

    alerts: List[str] = []
    severity = "SAFE"
    rule_codes: List[str] = []
    alternatives: List[str] = []

    # Check relational SafetyRule table if db session provided
    if db is not None:
        rules = db.query(SafetyRule).filter(SafetyRule.is_active.is_(True)).all()
        for rule in rules:
            if not _rule_matches_profile(rule, profile, oncology_context or ""):
                continue
            patterns = [p.strip().lower() for p in (rule.substance_pattern or "").split(",") if p.strip()]
            if any(pat in text_blob for pat in patterns):
                if _severity_rank(rule.severity) > _severity_rank(severity):
                    severity = rule.severity
                alerts.append(rule.clinical_rationale)
                rule_codes.append(rule.rule_code)
                if rule.alternative_suggestion:
                    alternatives.append(rule.alternative_suggestion)

    # Oncology / hormone-sensitive screening safeguard
    onc_blob = " ".join(
        filter(
            None,
            [
                oncology_context or "",
                profile.chronic_conditions if profile else "",
            ],
        )
    ).lower()

    has_oncology_flag = any(
        k in onc_blob
        for k in (
            "cancer",
            "carcinoma",
            "malignan",
            "bi-rads",
            "tumor",
            "oncology",
            "ca-125",
            "ca 125",
            "psa",
            "cea",
            "afp",
            "ca 19-9",
            "atypical",
            "biopsy",
        )
    )

    if has_oncology_flag:
        if "soya" in text_blob or "isoflavones" in text_blob:
            severity = "CONTRAINDICATED"
            msg = "Contains phytoestrogens (Soya Isoflavones); avoid in hormone-sensitive or oncology workups without oncologist clearance."
            if msg not in alerts:
                alerts.append(msg)
        else:
            if severity == "SAFE":
                severity = "CAUTION"
            msg = "Oncology/abnormal screening flag detected — confirm all nutraceuticals with your treating physician/oncologist first."
            if msg not in alerts:
                alerts.append(msg)

    if profile is not None:
        if profile.age is not None and profile.age < 12:
            if "under 12" in text_blob or any(k in product.name.lower() for k in ("cysteb", "lass health", "weizap")):
                severity = "CONTRAINDICATED"
                msg = "Not intended for individuals under 12 years of age."
                if msg not in alerts:
                    alerts.append(msg)

        if profile.is_pregnant_or_nursing:
            if any(k in text_blob for k in ("pregnant", "lactating", "nursing", "ashwagandha", "garcinia", "guggul", "soya isoflavones")):
                severity = "CONTRAINDICATED"
                msg = "Avoid or obtain explicit physician clearance during pregnancy/lactation."
                if msg not in alerts:
                    alerts.append(msg)

        if profile.caffeine_sensitive and any(k in text_blob for k in ("coffee", "caffeine", "green tea extract")):
            if severity != "CONTRAINDICATED":
                severity = "CAUTION"
            msg = "Contains caffeine/coffee extract; avoid if caffeine-sensitive or taken late in the day."
            if msg not in alerts:
                alerts.append(msg)

        if profile.allergies:
            for allergen in [a.strip().lower() for a in profile.allergies.split(",") if a.strip()]:
                if allergen in text_blob or (allergen == "soy" and "soya" in text_blob):
                    severity = "CONTRAINDICATED"
                    msg = f"Potential allergen match detected: '{allergen}'."
                    if msg not in alerts:
                        alerts.append(msg)

        meds_blob = (profile.current_medications or "").lower()
        cond_blob = (profile.chronic_conditions or "").lower()

        if meds_blob and any(k in text_blob for k in ("piperine", "curcumin", "guggul", "omega-3")):
            if any(m in meds_blob for m in ("warfarin", "aspirin", "blood thinner", "anticoagulant", "metformin", "insulin", "thyroid", "levothyroxine", "chemotherapy")):
                if severity == "SAFE":
                    severity = "CAUTION"
                msg = "Bioavailability enhancers/herbs (Piperine, Curcumin, Guggul) may alter absorption or activity of current medications."
                if msg not in alerts:
                    alerts.append(msg)

        if cond_blob and ("thyroid" in cond_blob or "hypothyroid" in cond_blob):
            if "ashwagandha" in text_blob or "soya" in text_blob:
                if severity == "SAFE":
                    severity = "CAUTION"
                msg = "Monitor thyroid function closely when combining Ashwagandha/Soy isoflavones with thyroid conditions."
                if msg not in alerts:
                    alerts.append(msg)

    if not alerts:
        return SafetyAlert(
            product_name=product.name,
            severity="SAFE",
            reason="No contraindications detected for current patient profile.",
        )

    return SafetyAlert(
        product_name=product.name,
        severity=severity,
        reason=" ".join(alerts),
        rule_code=", ".join(rule_codes) if rule_codes else None,
        alternative_suggestion=" ".join(alternatives) if alternatives else None,
    )


def screen_products_for_patient(
    products: List[Product],
    profile: Optional[PatientProfile],
    oncology_context: Optional[str] = None,
    db: Optional[Session] = None,
) -> List[SafetyAlert]:
    return [evaluate_product_safety(p, profile, oncology_context=oncology_context, db=db) for p in products]


def _extract_lab_biomarker_flags(lab_reports: Optional[List[LabReport]]) -> Tuple[bool, dict]:
    """Extracts Ferritin, Vitamin D, B12, and TSH status from uploaded LabReports."""
    if not lab_reports:
        return False, {}
    markers = {}
    for rep in lab_reports:
        try:
            parsed = json.loads(rep.extracted_json or "{}")
            for bm in parsed.get("biomarkers", []):
                name = str(bm.get("name", "")).lower()
                flag = str(bm.get("flag", "NORMAL")).upper()
                val = bm.get("value", "")
                unit = bm.get("unit", "")
                for key in ("ferritin", "vitamin d", "25-oh", "b12", "cobalamin", "tsh", "iron", "hemoglobin"):
                    if key in name:
                        markers[key] = {"name": bm.get("name"), "flag": flag, "value": f"{val} {unit}".strip()}
        except Exception:
            continue
    return True, markers


def evaluate_skin_hair_item_safety(
    db: Session,
    item: SkinHairSupplementProduct,
    profile: Optional[PatientProfile],
    lab_reports: Optional[List[LabReport]] = None,
) -> SafetyAlert:
    """
    Deterministic Safety Evaluator for Dermocosmetics, Skincare, Haircare, and Oral Supplements.
    Checks pregnancy/lactation actives, pediatric exclusions, drug-supplement spacing/interactions,
    sensitive skin/fragrance/essential oils, upper limits, and missing/abnormal Ferritin/D3/B12/TSH labs.
    """
    actives_list = []
    try:
        actives_list = json.loads(item.key_active_ingredients_json or "[]")
    except Exception:
        actives_list = []

    text_blob = " ".join(
        filter(
            None,
            [
                item.brand,
                item.product_name,
                item.category,
                item.sub_category,
                " ".join(actives_list),
                item.suitable_for,
                item.safety_notes,
            ],
        )
    ).lower()

    full_label = f"{item.brand} {item.product_name}"
    severity = "SAFE"
    reasons: List[str] = []
    rule_codes: List[str] = []
    alternatives: List[str] = []

    rules = db.query(SafetyRule).filter(SafetyRule.is_active.is_(True)).all()
    for rule in rules:
        if not _rule_matches_profile(rule, profile, text_blob):
            continue
        patterns = [p.strip().lower() for p in (rule.substance_pattern or "").split(",") if p.strip()]
        if any(pat in text_blob for pat in patterns):
            if _severity_rank(rule.severity) > _severity_rank(severity):
                severity = rule.severity
            if rule.clinical_rationale not in reasons:
                reasons.append(rule.clinical_rationale)
            if rule.rule_code not in rule_codes:
                rule_codes.append(rule.rule_code)
            if rule.alternative_suggestion and rule.alternative_suggestion not in alternatives:
                alternatives.append(rule.alternative_suggestion)

    if profile is not None:
        if profile.is_pregnant_or_nursing:
            if any(k in text_blob for k in ("retinol", "retinoid", "tretinoin", "adapalene", "hydroquinone", "minoxidil", "finasteride", "salicylic acid 2%")):
                severity = "CONTRAINDICATED"
                msg = "Pregnancy/Lactation Contraindication: avoid retinoids, hydroquinone, minoxidil, and high-strength leave-on BHA."
                if msg not in reasons:
                    reasons.append(msg)
                    alternatives.append("Pregnancy-safe alternative: Azelaic Acid 10%, Niacinamide 5%, Cetaphil/Simple Cleanser, and Zinc Mineral SPF.")

        if profile.age is not None and profile.age < 18:
            if any(k in text_blob for k in ("retinol", "tretinoin", "adapalene", "hydroquinone", "minoxidil", "biotin 5000", "biotin 10000", "glycolic acid 10")):
                severity = "CONTRAINDICATED"
                msg = f"Pediatric/Adolescent Restriction (age {profile.age}): adult-strength topical retinoids/peels/minoxidil and adult high-dose hair tablets require specialist clearance."
                if msg not in reasons:
                    reasons.append(msg)

        if profile.allergies:
            for alg in [a.strip().lower() for a in profile.allergies.split(",") if a.strip()]:
                if alg in text_blob:
                    severity = "CONTRAINDICATED"
                    msg = f"Patient allergen '{alg}' detected in product formulation."
                    if msg not in reasons:
                        reasons.append(msg)

        sens_blob = _profile_sensitivity_blob(profile)
        if any(k in sens_blob for k in ("sensitive", "eczema", "rosacea", "atopic")) and any(
            trig in text_blob for trig in ("fragrance", "essential oil", "parfum", "rosemary oil", "tea tree", "denatured alcohol")
        ):
            if severity == "SAFE":
                severity = "CAUTION"
            msg = "Contains fragrance or essential oils that may flare sensitive/eczema-prone skin."
            if msg not in reasons:
                reasons.append(msg)
                alternatives.append("Prefer fragrance-free Cetaphil, CeraVe, Simple, Sebamed, or Bioderma Atoderm.")

        has_labs, markers = _extract_lab_biomarker_flags(lab_reports)
        is_hair_or_supp = item.category in ("hair", "supplement") and any(
            k in text_blob for k in ("biotin", "iron", "vitamin d", "b12", "hair fall", "minoxidil", "redensyl", "procapil", "zinc")
        )
        if is_hair_or_supp:
            if not has_labs:
                if severity == "SAFE":
                    severity = "CAUTION"
                msg = "Missing baseline Hair-Fall / Micronutrient Lab Panel (Ferritin, Vitamin D, B12, TSH): verify deficiency status before long-term oral supplementation."
                if msg not in reasons:
                    reasons.append(msg)
            else:
                abnormal = [
                    f"{v['name']} ({v['flag']}: {v['value']})"
                    for v in markers.values()
                    if v["flag"] in ("LOW", "HIGH", "CRITICAL")
                ]
                if abnormal and "redensyl" in text_blob or ("minoxidil" in text_blob and abnormal):
                    if severity == "SAFE":
                        severity = "CAUTION"
                    msg = f"Abnormal hair-fall/metabolic biomarkers recorded ({', '.join(abnormal[:3])}); address systemic root causes with clinician."
                    if msg not in reasons:
                        reasons.append(msg)

    if not reasons:
        return SafetyAlert(
            product_name=full_label,
            severity="SAFE",
            reason=item.safety_notes or "Dermatological & clinical safety profile clear for patient parameters.",
        )

    return SafetyAlert(
        product_name=full_label,
        severity=severity,
        reason=" ".join(reasons),
        rule_code=", ".join(rule_codes) if rule_codes else None,
        alternative_suggestion=" ".join(alternatives) if alternatives else None,
    )


def check_routine_layering_and_safety(
    db: Session,
    items: List[SkinHairSupplementProduct],
    profile: Optional[PatientProfile],
    lab_reports: Optional[List[LabReport]] = None,
    query_text: Optional[str] = None,
) -> Tuple[str, bool, List[SafetyAlert]]:
    """
    Screens a list of Skin/Hair/Supplement products + routine text for:
    1) Per-item pregnancy/age/drug/lab safety flags
    2) Multi-product active layering conflicts (Retinol + Glycolic/Salicylic/BPO, duplicate high-dose nutrients)
    """
    alerts: List[SafetyAlert] = []
    highest = "SAFE"

    combined_actives: List[str] = []
    if query_text:
        combined_actives.append(query_text)

    for item in items:
        al = evaluate_skin_hair_item_safety(db, item, profile, lab_reports=lab_reports)
        if _severity_rank(al.severity) > _severity_rank(highest):
            highest = al.severity
        alerts.append(al)
        combined_actives.append(f"{item.brand} {item.product_name} {item.key_active_ingredients_json}")

    combined_blob = " ".join(combined_actives).lower()
    layering_alert = _detect_layering_conflicts(combined_blob)
    if layering_alert is not None:
        if _severity_rank(layering_alert.severity) > _severity_rank(highest):
            highest = layering_alert.severity
        alerts.insert(0, layering_alert)

    # Check cumulative Zinc or Vitamin A supplement stacking
    zinc_hits = sum(1 for it in items if it.category == "supplement" and "zinc" in (it.key_active_ingredients_json or "").lower())
    vit_a_hits = sum(1 for it in items if it.category == "supplement" and "vitamin a" in (it.key_active_ingredients_json or "").lower())
    if zinc_hits > 1 or vit_a_hits > 1:
        if _severity_rank("CAUTION") > _severity_rank(highest):
            highest = "CAUTION"
        alerts.insert(
            0,
            SafetyAlert(
                product_name="Duplicate Oral Micronutrient Stack",
                severity="CAUTION",
                reason="Multiple oral supplements contain overlapping Zinc/Vitamin A; cumulative stacking risks upper-limit toxicity or copper depletion.",
                rule_code="SUPP_HIGH_VIT_A_ZINC_UPPER_LIMIT",
                alternative_suggestion="Consolidate to one balanced daily tablet and confirm serum levels with clinician.",
            ),
        )

    blocked = highest == "CONTRAINDICATED"
    return highest, blocked, alerts
