from typing import List, Optional, Tuple
from sqlalchemy.orm import Session
from models import PatientProfile, Product, SafetyRule
from schemas import SafetyAlert


def _severity_rank(sev: str) -> int:
    return {"SAFE": 0, "CAUTION": 1, "CONTRAINDICATED": 2}.get(sev.upper(), 0)


def _rule_matches_profile(rule: SafetyRule, profile: Optional[PatientProfile], context_text: str) -> bool:
    cat = (rule.rule_category or "").upper()
    triggers = [t.strip().lower() for t in (rule.trigger_keyword or "").split(",") if t.strip()]
    ctx_lower = (context_text or "").lower()

    if profile is None:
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
        allergy_blob = (profile.allergies or "").lower()
        return any(t in allergy_blob for t in triggers)
    if cat == "HERB_DRUG_INTERACTION":
        med_blob = " ".join(filter(None, [profile.current_medications, profile.chronic_conditions])).lower()
        return any(t in med_blob for t in triggers)
    if cat in ("ORGAN_CONCERN", "ONCOLOGY"):
        cond_blob = " ".join(filter(None, [profile.chronic_conditions, profile.current_medications, ctx_lower])).lower()
        return any(t in cond_blob for t in triggers)
    return False


def evaluate_query_safety_gate(
    db: Session,
    query_or_substance: str,
    profile: Optional[PatientProfile],
) -> Tuple[str, bool, List[SafetyAlert]]:
    """
    Deterministic Relational Safety Gate executed FIRST before invoking any LLM.
    Evaluates all active rows in `safety_rules` against patient profile + user query.
    Returns (overall_status, blocked_bool, alerts).
    """
    q_lower = (query_or_substance or "").lower()
    rules = db.query(SafetyRule).filter(SafetyRule.is_active.is_(True)).all()
    matched_alerts: List[SafetyAlert] = []
    highest = "SAFE"

    for rule in rules:
        if not _rule_matches_profile(rule, profile, q_lower):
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

    if not matched_alerts and profile is not None:
        # Also evaluate if explicit allergy term appears directly in query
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
