import json
import os
from typing import Dict, Any
from sqlalchemy.orm import Session

from core.ai import get_embeddings_batch
from database import SessionLocal, Base, engine
from models import (
    SkinHairSupplementProduct,
    SafetyRule,
    User,
    PatientProfile,
)

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")


def _load_json(filename: str) -> dict:
    path = os.path.join(DATA_DIR, filename)
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def ensure_safety_rules_upserted(db: Session) -> int:
    """Upserts any new deterministic safety rules (including Skin/Hair/Supplement rules) cleanly by rule_code."""
    rules_data = _load_json("safety_rules_dataset.json").get("rules", [])
    existing_codes = {
        r[0] for r in db.query(SafetyRule.rule_code).all()
    }
    added = 0
    for item in rules_data:
        if item["rule_code"] in existing_codes:
            continue
        db.add(
            SafetyRule(
                rule_code=item["rule_code"],
                rule_category=item["rule_category"],
                trigger_keyword=item["trigger_keyword"],
                substance_pattern=item["substance_pattern"],
                min_age=item.get("min_age"),
                max_age=item.get("max_age"),
                severity=item.get("severity", "CAUTION"),
                clinical_rationale=item["clinical_rationale"],
                alternative_suggestion=item.get("alternative_suggestion"),
                is_active=True,
            )
        )
        added += 1
    if added:
        db.commit()
    return added


def backfill_demo_patient_skin_hair_profiles(db: Session) -> int:
    """Populates realistic skin, hair, and supplement fields on demo patients when missing."""
    demo_updates = {
        "patient@mczen.ai": {
            "skin_type": "Combination",
            "skin_concerns": "Occasional T-zone congestion, dullness, mild pigmentation",
            "hair_scalp_concerns": "Seasonal hair shedding, dry ends",
            "current_supplements": "Omega-3 Fish Oil 1000mg, Vitamin D3 2000 IU",
        },
        "pregnant@mczen.ai": {
            "skin_type": "Sensitive / Dry",
            "skin_concerns": "Pregnancy melasma, barrier dryness, hormonal breakouts",
            "hair_scalp_concerns": "Dry scalp, mild postpartum prep concern",
            "current_supplements": "Prenatal Iron Bisglycinate 30mg, Folic Acid 400mcg",
        },
        "child@mczen.ai": {
            "skin_type": "Normal / Sensitive",
            "skin_concerns": "Mild dry cheeks",
            "hair_scalp_concerns": "None",
            "current_supplements": "Pediatric Vitamin D3 Drops 400 IU",
        },
        "thyroid@mczen.ai": {
            "skin_type": "Dry / Sensitive",
            "skin_concerns": "Chronic dryness, barrier flakiness, uneven tone",
            "hair_scalp_concerns": "Diffuse hair thinning, brittle strands",
            "current_supplements": "Biotin 5000mcg, Iron 65mg (morning dosing needs 4h separation from Levothyroxine & 72h Biotin lab hold)",
        },
        "diabetes@mczen.ai": {
            "skin_type": "Oily / Acne-Prone",
            "skin_concerns": "Post-acne marks, large pores, mild acanthosis nigricans watch",
            "hair_scalp_concerns": "Oily scalp, mild dandruff",
            "current_supplements": "Magnesium Glycinate 400mg, Multivitamin",
        },
    }
    updated = 0
    for email, fields in demo_updates.items():
        user = db.query(User).filter(User.email == email).first()
        if not user or not user.patient_profile:
            continue
        prof: PatientProfile = user.patient_profile
        changed = False
        for key, val in fields.items():
            if not getattr(prof, key, None):
                setattr(prof, key, val)
                changed = True
        if changed:
            updated += 1
    if updated:
        db.commit()
    return updated


def ensure_skin_hair_seeded(db: Session, force_reseed: bool = False) -> Dict[str, Any]:
    """
    Seeds 540+ Skin Health, Hair Health, Dermocosmetics/Pharmacy Skincare, and Oral Supplement records
    with pgvector embeddings, upserts new safety rules, and backfills demo patient skin/hair profiles.
    """
    added_rules = ensure_safety_rules_upserted(db)

    existing_count = db.query(SkinHairSupplementProduct).count()
    items = _load_json("skin_hair_supplements_dataset.json").get("items", [])

    seeded = 0
    if force_reseed or existing_count < len(items):
        if force_reseed:
            db.query(SkinHairSupplementProduct).delete()
            db.commit()
            existing_keys = set()
        else:
            existing_keys = {
                (b.lower(), p.lower())
                for b, p in db.query(
                    SkinHairSupplementProduct.brand,
                    SkinHairSupplementProduct.product_name,
                ).all()
            }

        pending = [
            it
            for it in items
            if (it["brand"].strip().lower(), it["product_name"].strip().lower()) not in existing_keys
        ]
        if pending:
            embed_texts = []
            for it in pending:
                actives = ", ".join(it.get("key_active_ingredients") or [])
                embed_texts.append(
                    f"Brand: {it['brand']} | Product: {it['product_name']} | "
                    f"Category: {it['category']} ({it.get('sub_category') or ''}) | "
                    f"Pharmacy-Grade: {it.get('is_pharmacy_grade', False)} | "
                    f"Form: {it.get('form_factor') or ''} | "
                    f"Active Ingredients: {actives} | "
                    f"Suitable For: {it.get('suitable_for') or ''} | "
                    f"Safety Notes: {it.get('safety_notes') or ''} | "
                    f"Usage Timing: {it.get('usage_timing') or ''}"
                )
            vectors = get_embeddings_batch(embed_texts, allow_offline_fallback=True)
            for it, vec in zip(pending, vectors):
                row = SkinHairSupplementProduct(
                    brand=it["brand"],
                    product_name=it["product_name"],
                    category=it["category"],
                    sub_category=it.get("sub_category"),
                    is_pharmacy_grade=bool(it.get("is_pharmacy_grade", False)),
                    form_factor=it.get("form_factor"),
                    key_active_ingredients_json=json.dumps(it.get("key_active_ingredients") or []),
                    suitable_for=it.get("suitable_for"),
                    safety_notes=it.get("safety_notes"),
                    usage_timing=it.get("usage_timing"),
                    embedding=vec,
                )
                db.add(row)
                seeded += 1
            db.commit()

    backfilled_profiles = backfill_demo_patient_skin_hair_profiles(db)
    total = db.query(SkinHairSupplementProduct).count()
    return {
        "skin_hair_supplements": total,
        "newly_seeded": seeded,
        "added_safety_rules": added_rules,
        "backfilled_demo_profiles": backfilled_profiles,
    }


def seed_skin_hair_database():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        summary = ensure_skin_hair_seeded(db, force_reseed=False)
        print(f"Skin/Hair/Supplements seed complete: {summary}")
    finally:
        db.close()


if __name__ == "__main__":
    seed_skin_hair_database()
