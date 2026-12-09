from typing import List, Optional
from models import PatientProfile, Product
from schemas import SafetyAlert


def evaluate_product_safety(
    product: Product,
    profile: Optional[PatientProfile],
) -> SafetyAlert:
    """
    Deterministic clinical safety & contraindication screener.
    Evaluates a formulation against patient age, pregnancy/nursing status,
    caffeine sensitivity, allergies, medications, and chronic conditions.
    """
    if profile is None:
        return SafetyAlert(
            product_name=product.name,
            severity="SAFE",
            reason="No patient-specific contraindication flags recorded on profile.",
        )

    text_blob = " ".join(
        filter(
            None,
            [
                product.name,
                product.category,
                product.ingredients,
                product.warnings,
                product.side_effects,
            ],
        )
    ).lower()

    alerts: List[str] = []
    severity = "SAFE"

    # 1. Pediatric age restriction (< 12 years)
    if profile.age is not None and profile.age < 12:
        if "under 12" in text_blob or any(
            k in product.name.lower() for k in ("cysteb", "lass health", "weizap")
        ):
            severity = "CONTRAINDICATED"
            alerts.append("Not intended for individuals under 12 years of age.")

    # 2. Pregnancy / Nursing screening
    if profile.is_pregnant_or_nursing:
        if any(
            k in text_blob
            for k in (
                "pregnant",
                "lactating",
                "nursing",
                "ashwagandha",
                "garcinia",
                "guggul",
                "soya isoflavones",
            )
        ):
            severity = "CONTRAINDICATED"
            alerts.append(
                "Avoid or obtain explicit physician clearance during pregnancy/lactation."
            )

    # 3. Caffeine / Stimulant sensitivity
    if profile.caffeine_sensitive and any(
        k in text_blob for k in ("coffee", "caffeine", "green tea extract")
    ):
        if severity != "CONTRAINDICATED":
            severity = "CAUTION"
        alerts.append(
            "Contains caffeine/coffee extract; avoid if caffeine-sensitive or taken late in the day."
        )

    # 4. Allergen keyword cross-check (e.g., soy, oats, gluten)
    if profile.allergies:
        allergies_tokens = [
            a.strip().lower() for a in profile.allergies.split(",") if a.strip()
        ]
        for allergen in allergies_tokens:
            if allergen in text_blob or (allergen == "soy" and "soya" in text_blob):
                severity = "CONTRAINDICATED"
                alerts.append(f"Potential allergen match detected: '{allergen}'.")

    # 5. Herb–Drug / Chronic condition interaction check
    meds_blob = (profile.current_medications or "").lower()
    cond_blob = (profile.chronic_conditions or "").lower()

    if meds_blob:
        if any(k in text_blob for k in ("piperine", "curcumin", "guggul", "omega-3")):
            if any(
                m in meds_blob
                for m in ("warfarin", "aspirin", "blood thinner", "anticoagulant", "metformin", "insulin", "thyroid", "levothyroxine")
            ):
                if severity == "SAFE":
                    severity = "CAUTION"
                alerts.append(
                    "Bioavailability enhancers/herbs (Piperine, Curcumin, Guggul) may alter absorption or activity of current medications."
                )

    if cond_blob and ("thyroid" in cond_blob or "hypothyroid" in cond_blob):
        if "ashwagandha" in text_blob or "soya" in text_blob:
            if severity == "SAFE":
                severity = "CAUTION"
            alerts.append(
                "Monitor thyroid function closely when combining Ashwagandha/Soy isoflavones with thyroid conditions."
            )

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
    )


def screen_products_for_patient(
    products: List[Product],
    profile: Optional[PatientProfile],
) -> List[SafetyAlert]:
    return [evaluate_product_safety(p, profile) for p in products]
