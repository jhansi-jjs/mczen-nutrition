import json
import os
import sys
from sqlalchemy import text
from sqlalchemy.orm import Session

from core.ai import get_embeddings_batch
from core.logging import logger
from core.security import get_password_hash
from database import ACTIVE_DB_BACKEND, Base, SessionLocal, engine
from models import (
    Assessment,
    CarePlan,
    FoodGuidance,
    FoodItem,
    LabReport,
    PatientProfile,
    PharmacyProduct,
    Product,
    SafetyRule,
    User,
    UserRole,
)


def ensure_seeded(db: Session, force_reseed: bool = False, include_demo_users: bool = True) -> dict:
    """
    Idempotently seeds Company Products, Pharmacy & Ayurvedic Formulations (200+),
    Foods & Nutrition KB (300+), FoodGuidance, Relational SafetyRules, and realistic
    multi-profile sample patient/clinician records.
    """
    existing_products = db.query(Product).count()
    existing_pharmacy = db.query(PharmacyProduct).count()
    existing_foods = db.query(FoodItem).count()
    existing_food_guides = db.query(FoodGuidance).count()
    existing_rules = db.query(SafetyRule).count()

    base_dir = os.path.dirname(os.path.abspath(__file__))

    if force_reseed:
        db.query(Product).delete()
        db.query(PharmacyProduct).delete()
        db.query(FoodItem).delete()
        db.query(FoodGuidance).delete()
        db.query(SafetyRule).delete()
        db.commit()
        existing_products = existing_pharmacy = existing_foods = existing_food_guides = existing_rules = 0

    seeded_products = seeded_pharmacy = seeded_foods = seeded_guides = seeded_rules = 0

    # 1. Company Products
    products_path = os.path.join(base_dir, "data", "mczen_products_dataset.json")
    if existing_products == 0 and os.path.exists(products_path):
        products_list = json.load(open(products_path, "r", encoding="utf-8")).get("products", [])
        embed_texts, rows_data = [], []
        for p in products_list:
            name = p.get("name")
            category = p.get("category", "")
            form = p.get("form", "")
            pack_size = p.get("pack_size", "")
            brand_line = p.get("brand_line", "")
            ingredients_raw = p.get("ingredients", [])
            ingredients_str = (
                ", ".join(f"{i.get('name')} ({i.get('amount')})" for i in ingredients_raw if isinstance(i, dict))
                if isinstance(ingredients_raw, list)
                else str(ingredients_raw)
            )
            benefits_str = "; ".join(p.get("benefits", [])) if isinstance(p.get("benefits"), list) else str(p.get("benefits", ""))
            usage_str = p.get("usage", "")
            warnings_str = "; ".join(p.get("warnings", [])) if isinstance(p.get("warnings"), list) else str(p.get("warnings", ""))
            health_tags_str = ", ".join(p.get("health_tags", [])) if isinstance(p.get("health_tags"), list) else str(p.get("health_tags", ""))
            description = p.get("description") or f"{name} ({brand_line}) is a {category.lower()} supplied as {form} ({pack_size})."
            why_to_use = p.get("why_to_use") or f"Recommended for {health_tags_str.replace('_', ' ')}: {benefits_str}"
            embed_texts.append(
                f"Product: {name}. Description: {description}. Category: {category}. "
                f"Why to use: {why_to_use}. Benefits: {benefits_str}. Ingredients: {ingredients_str}. Tags: {health_tags_str}."
            )
            rows_data.append(
                dict(
                    name=name,
                    brand_line=brand_line,
                    manufacturer=p.get("manufacturer"),
                    category=category,
                    form=form,
                    pack_size=pack_size,
                    description=description,
                    ingredients=ingredients_str,
                    benefits=benefits_str,
                    why_to_use=why_to_use,
                    usage=usage_str,
                    warnings=warnings_str,
                    health_tags=health_tags_str,
                    side_effects=warnings_str,
                )
            )
        vectors = get_embeddings_batch(embed_texts, allow_offline_fallback=True)
        for row_kwargs, vec in zip(rows_data, vectors):
            db.add(Product(**row_kwargs, embedding=vec))
            seeded_products += 1
        db.commit()

    # 2. Pharmacy Products, Supplements & Classical Ayurvedic Formulations (210+)
    pharmacy_path = os.path.join(base_dir, "data", "pharmacy_catalog_dataset.json")
    if existing_pharmacy == 0 and os.path.exists(pharmacy_path):
        pharm_list = json.load(open(pharmacy_path, "r", encoding="utf-8")).get("pharmacy_products", [])
        embed_texts, rows_data = [], []
        for pp in pharm_list:
            embed_texts.append(
                f"Formulation/Medicine: {pp.get('name')} ({pp.get('generic_name')}). "
                f"Type: {pp.get('ayurvedic_classification', '')} {pp.get('dosage_form', '')}. "
                f"Class: {pp.get('drug_class')}. Category: {pp.get('category')}. "
                f"Dosha: {pp.get('dosha_effect', '')}. Biomarkers: {pp.get('target_biomarkers', '')}. "
                f"Ingredients: {pp.get('active_ingredients')}. Why to use: {pp.get('why_to_use')}. Tags: {pp.get('health_tags')}."
            )
            rows_data.append(
                dict(
                    name=pp.get("name"),
                    generic_name=pp.get("generic_name"),
                    drug_class=pp.get("drug_class"),
                    category=pp.get("category"),
                    dosage_form=pp.get("dosage_form"),
                    ayurvedic_classification=pp.get("ayurvedic_classification"),
                    dosha_effect=pp.get("dosha_effect"),
                    target_biomarkers=pp.get("target_biomarkers"),
                    prescription_required=bool(pp.get("prescription_required", False)),
                    source_database=pp.get("source_database"),
                    description=pp.get("description"),
                    active_ingredients=pp.get("active_ingredients"),
                    why_to_use=pp.get("why_to_use"),
                    typical_regimen=pp.get("typical_regimen"),
                    warnings=pp.get("warnings"),
                    health_tags=pp.get("health_tags"),
                )
            )
        vectors = get_embeddings_batch(embed_texts, allow_offline_fallback=True)
        for row_kwargs, vec in zip(rows_data, vectors):
            db.add(PharmacyProduct(**row_kwargs, embedding=vec))
            seeded_pharmacy += 1
        db.commit()

    # 3. Foods & Nutrition KB (330+ IFCT/USDA Indian & Global Foods)
    foods_kb_path = os.path.join(base_dir, "data", "foods_nutrition_kb.json")
    if existing_foods == 0 and os.path.exists(foods_kb_path):
        foods_list = json.load(open(foods_kb_path, "r", encoding="utf-8")).get("foods", [])
        embed_texts, rows_data = [], []
        for fd in foods_list:
            embed_texts.append(
                f"Food: {fd.get('name')} ({fd.get('food_group')}). "
                f"Prakriti: {fd.get('prakriti_suitability')}. "
                f"Vata {fd.get('vata_effect')}, Pitta {fd.get('pitta_effect')}, Kapha {fd.get('kapha_effect')}. "
                f"Targets: {fd.get('target_biomarkers')}. Notes: {fd.get('clinical_notes')}."
            )
            rows_data.append(
                dict(
                    name=fd.get("name"),
                    food_group=fd.get("food_group"),
                    region_origin=fd.get("region_origin"),
                    serving_size=fd.get("serving_size"),
                    calories_kcal=fd.get("calories_kcal"),
                    protein_g=fd.get("protein_g"),
                    carbs_g=fd.get("carbs_g"),
                    fat_g=fd.get("fat_g"),
                    fiber_g=fd.get("fiber_g"),
                    iron_mg=fd.get("iron_mg"),
                    vitamin_d_mcg=fd.get("vitamin_d_mcg"),
                    vitamin_b12_mcg=fd.get("vitamin_b12_mcg"),
                    calcium_mg=fd.get("calcium_mg"),
                    glycemic_index=fd.get("glycemic_index"),
                    glycemic_load=fd.get("glycemic_load"),
                    vata_effect=fd.get("vata_effect"),
                    pitta_effect=fd.get("pitta_effect"),
                    kapha_effect=fd.get("kapha_effect"),
                    prakriti_suitability=fd.get("prakriti_suitability"),
                    target_biomarkers=fd.get("target_biomarkers"),
                    clinical_notes=fd.get("clinical_notes"),
                )
            )
        vectors = get_embeddings_batch(embed_texts, allow_offline_fallback=True)
        for row_kwargs, vec in zip(rows_data, vectors):
            db.add(FoodItem(**row_kwargs, embedding=vec))
            seeded_foods += 1
        db.commit()

    # 4. Food Guidance Tag Playbooks
    food_guide_path = os.path.join(base_dir, "data", "food_recommendations_dataset.json")
    if existing_food_guides == 0 and os.path.exists(food_guide_path):
        guide_list = json.load(open(food_guide_path, "r", encoding="utf-8")).get("food_guidance", [])
        embed_texts, rows_data = [], []
        for fg in guide_list:
            tag = fg.get("health_tag")
            favor_str = "; ".join(fg.get("foods_to_favor", [])) if isinstance(fg.get("foods_to_favor"), list) else str(fg.get("foods_to_favor", ""))
            limit_str = "; ".join(fg.get("foods_to_limit", [])) if isinstance(fg.get("foods_to_limit"), list) else str(fg.get("foods_to_limit", ""))
            rel_prods_str = ", ".join(fg.get("related_products", [])) if isinstance(fg.get("related_products"), list) else str(fg.get("related_products", ""))
            embed_texts.append(f"Health Tag: {tag}. Foods to favor: {favor_str}. Foods to limit: {limit_str}. Related products: {rel_prods_str}.")
            rows_data.append(
                dict(
                    health_tag=tag,
                    foods_to_favor=favor_str,
                    foods_to_limit=limit_str,
                    related_products=rel_prods_str,
                )
            )
        vectors = get_embeddings_batch(embed_texts, allow_offline_fallback=True)
        for row_kwargs, vec in zip(rows_data, vectors):
            db.add(FoodGuidance(**row_kwargs, embedding=vec))
            seeded_guides += 1
        db.commit()

    # 5. Deterministic Relational Safety Rules
    rules_path = os.path.join(base_dir, "data", "safety_rules_dataset.json")
    if existing_rules == 0 and os.path.exists(rules_path):
        rules_list = json.load(open(rules_path, "r", encoding="utf-8")).get("rules", [])
        for r in rules_list:
            if not db.query(SafetyRule).filter(SafetyRule.rule_code == r["rule_code"]).first():
                db.add(SafetyRule(**r, is_active=True))
                seeded_rules += 1
        db.commit()

    from seed_skin_hair_supplements import ensure_skin_hair_seeded

    if include_demo_users:
        seed_demo_accounts(db)

    skin_hair_summary = ensure_skin_hair_seeded(db, force_reseed=force_reseed)

    summary = {
        "products": seeded_products or existing_products,
        "pharmacy_products": seeded_pharmacy or existing_pharmacy,
        "foods": seeded_foods or existing_foods,
        "food_guidance": seeded_guides or existing_food_guides,
        "safety_rules": seeded_rules or existing_rules,
        "skin_hair_supplements": skin_hair_summary.get("skin_hair_supplements", 0),
        "reseeded": bool(
            force_reseed
            or seeded_products
            or seeded_pharmacy
            or seeded_foods
            or seeded_rules
            or skin_hair_summary.get("newly_seeded", 0)
        ),
    }
    logger.info("Knowledge base ready: %s", summary)
    return summary


def seed_demo_accounts(db: Session) -> None:
    """
    Idempotently creates sample Doctor, Specialist, and 4 clinically diverse demo Patients
    (pediatric, pregnant, polypharmacy Rx drugs, assessed adult) without altering real user accounts.
    """
    demo_pw = get_password_hash("ClinicalPass123!")

    def get_or_create(email: str, role: UserRole, full_name: str, **profile_fields) -> PatientProfile:
        user = db.query(User).filter(User.email == email).first()
        if not user:
            user = User(email=email, hashed_password=demo_pw, role=role, is_active=True)
            db.add(user)
            db.commit()
            db.refresh(user)
            prof = PatientProfile(user_id=user.id, full_name=full_name, **profile_fields)
            db.add(prof)
            db.commit()
            db.refresh(prof)
            return prof
        return user.patient_profile

    doc_prof = get_or_create(
        "doctor@mczen.ai",
        UserRole.DOCTOR,
        "Dr. Ananya Sharma, MD",
        age=42,
        gender="Female",
    )
    spec_prof = get_or_create(
        "specialist@mczen.ai",
        UserRole.SPECIALIST,
        "Vaidya Raghav Nair (BAMS, Clinical Nutrition)",
        age=38,
        gender="Male",
    )

    ped_prof = get_or_create(
        "pediatric.demo@mczen.ai",
        UserRole.PATIENT,
        "[Demo] Aarav Menon (Pediatric, Age 9)",
        age=9,
        gender="Male",
        height=134.0,
        weight=29.0,
        bmi=16.15,
        allergies="peanut, tree nut",
        caffeine_sensitive=True,
        chronic_conditions="Mild seasonal allergic rhinitis",
    )
    preg_prof = get_or_create(
        "pregnant.demo@mczen.ai",
        UserRole.PATIENT,
        "[Demo] Meera Iyer (2nd Trimester Pregnancy)",
        age=29,
        gender="Female",
        height=160.0,
        weight=61.0,
        bmi=23.8,
        is_pregnant_or_nursing=True,
        allergies="sesame",
        current_medications="Prenatal Folic Acid 400mcg",
        chronic_conditions="Pregnancy, mild antenatal anemia",
        dosha="Pitta-Vata",
        vata_percentage=36.0,
        pitta_percentage=44.0,
        kapha_percentage=20.0,
    )
    poly_prof = get_or_create(
        "polypharmacy.demo@mczen.ai",
        UserRole.PATIENT,
        "[Demo] Ramesh Kulkarni (Polypharmacy Cardiac/Metabolic)",
        age=58,
        gender="Male",
        height=172.0,
        weight=82.0,
        bmi=27.7,
        caffeine_sensitive=True,
        allergies="shellfish",
        current_medications="Warfarin 5mg, Metformin 1000mg, Levothyroxine 50mcg, Atorvastatin 20mg",
        chronic_conditions="Atrial Fibrillation, Type 2 Diabetes, Hypothyroidism, Dyslipidemia",
        dosha="Kapha-Vata",
        vata_percentage=38.0,
        pitta_percentage=20.0,
        kapha_percentage=42.0,
    )
    adult_prof = get_or_create(
        "adult.demo@mczen.ai",
        UserRole.PATIENT,
        "[Demo] Kavya Patel (Assessed Adult — Gut & Stress)",
        age=34,
        gender="Female",
        height=163.0,
        weight=59.0,
        bmi=22.2,
        dosha="Pitta-Vata",
        vata_percentage=35.0,
        pitta_percentage=45.0,
        kapha_percentage=20.0,
        health_score=78,
        stress_level="Moderate",
    )

    # Seed sample Lab Report + Pending Care Plan for Polypharmacy & Pregnant patients if missing
    if poly_prof and db.query(LabReport).filter(LabReport.patient_id == poly_prof.id).count() == 0:
        db.add(
            LabReport(
                patient_id=poly_prof.id,
                uploaded_by_user_id=poly_prof.user_id,
                filename="demo_cardiometabolic_panel.png",
                report_category="GENERAL_LAB",
                triage_level="DOCTOR_FOLLOWUP_RECOMMENDED",
                treat_at_home_safe=False,
                doctor_visit_required=True,
                doctor_recommendation="DOCTOR CONSULTATION REQUIRED: Elevated HbA1c, LDL, and TSH on Warfarin + Levothyroxine + Metformin.",
                biomarkers_json=json.dumps([
                    {"name": "HbA1c", "value": "7.2", "unit": "%", "reference_range": "4.0 - 5.6 %", "status": "HIGH"},
                    {"name": "LDL Cholesterol", "value": "148", "unit": "mg/dL", "reference_range": "0 - 100 mg/dL", "status": "HIGH"},
                    {"name": "TSH", "value": "6.8", "unit": "mIU/L", "reference_range": "0.4 - 4.5 mIU/L", "status": "HIGH"},
                ]),
                risk_flags_json=json.dumps(["HbA1c HIGH (7.2%)", "LDL Cholesterol HIGH (148 mg/dL)", "TSH HIGH (6.8 mIU/L)"]),
                recommended_tags_json=json.dumps(["hba1c", "heart_health", "tsh"]),
                home_remedies_json=json.dumps(["Foxtail Millet + Barley low-GI swaps", "Rolled Oats with soaked chia (separate 4h from Levothyroxine)"]),
                company_supplements_json=json.dumps([]),
                pharmacy_options_json=json.dumps([]),
                recommended_exercises_json=json.dumps([]),
                daily_regimen_json=json.dumps([]),
                ai_interpretation="Multimorbidity glycemic/thyroid/anticoagulant panel flagged for physician medication spacing and INR oversight.",
            )
        )
        db.add(
            CarePlan(
                patient_id=poly_prof.id,
                created_by_user_id=spec_prof.user_id,
                status="SPECIALIST_REVIEWED",
                title="[Demo] Cardiometabolic & Thyroid Safe Protocol",
                goal_tags_json=json.dumps(["heart_health", "hba1c", "tsh"]),
                regimen_json=json.dumps([
                    {
                        "time_of_day": "Morning (6:00 AM — Alone)",
                        "product_name": "Levothyroxine Sodium (Rx — Keep 4h Gap from Iron/Calcium/Soy)",
                        "source": "PHARMACY_RX",
                        "prescription_required": True,
                        "category": "Thyroid Hormone Replacement",
                        "dosage": "1 tablet on empty stomach with plain water",
                        "safety_status": "CAUTION",
                        "safety_note": "Strictly separate 4 hours from minerals & soy.",
                    }
                ]),
                pharmacy_regimen_json=json.dumps([
                    {
                        "time_of_day": "Evening (Verify INR)",
                        "product_name": "Psyllium Husk (Isabgol Soluble Fiber)",
                        "source": "PHARMACY_OTC",
                        "prescription_required": False,
                        "category": "Soluble Fiber (2h Med Gap)",
                        "dosage": "1 tsp in 250 mL water 2 hours after evening medications",
                        "safety_status": "SAFE",
                        "safety_note": "Lowers LDL without Vitamin K2/Warfarin interference.",
                    }
                ]),
                dietary_plan_json=json.dumps({
                    "foods_to_favor": ["Foxtail Millet (Kangni)", "Barley Vegetable Soup (Yava Yusha)", "Rolled Oats Porridge"],
                    "foods_to_limit": ["High Vitamin-K2 supplements (Warfarin clash)", "Refined sugar", "Guggul/High-dose Curcumin without INR check"],
                }),
                recommended_exercises_json=json.dumps([
                    {
                        "name": "Zone-2 Brisk Walking",
                        "duration": "30 minutes",
                        "frequency": "5 days/week",
                        "intensity": "Moderate",
                        "why_it_helps": "Improves insulin sensitivity and LDL clearance safely.",
                        "precaution": "Monitor capillary glucose pre/post walk.",
                    }
                ]),
                seasonal_regimen="Ritu-Aligned Kapha-Vata Routine: Warm lightly spiced meals, early 7 PM dinner, 4h thyroid spacing.",
                specialist_notes="Removed Guggul and Curcumin supplements due to active Warfarin anticoagulation; substituted soluble beta-glucan foods.",
                lifestyle_notes="Requires Doctor signature for Warfarin INR monitoring schedule.",
            )
        )

    if preg_prof and db.query(CarePlan).filter(CarePlan.patient_id == preg_prof.id).count() == 0:
        db.add(
            CarePlan(
                patient_id=preg_prof.id,
                created_by_user_id=preg_prof.user_id,
                status="DRAFT",
                title="[Demo] Antenatal Pitta-Vata Nutrition Plan",
                goal_tags_json=json.dumps(["anemia", "digestion", "bone_health"]),
                regimen_json=json.dumps([]),
                pharmacy_regimen_json=json.dumps([
                    {
                        "time_of_day": "Morning (With Citrus Water)",
                        "product_name": "Oral Iron + Folate (Pregnancy WHO Standard)",
                        "source": "PHARMACY_OTC",
                        "prescription_required": False,
                        "category": "Prenatal Hematinic",
                        "dosage": "1 tablet per obstetrician",
                        "safety_status": "SAFE",
                        "safety_note": "Strictly excludes Ashwagandha, Triphala, and Guggul during pregnancy.",
                    }
                ]),
                dietary_plan_json=json.dumps({
                    "foods_to_favor": ["Pomegranate (Anar)", "Soaked Black Raisins", "Cooked Spinach + Lemon", "Ragi Porridge"],
                    "foods_to_limit": ["Ashwagandha", "Guggul", "Unripe Papaya", "Excess Caffeine (>200mg/day)"],
                }),
                recommended_exercises_json=json.dumps([
                    {
                        "name": "Prenatal Gentle Walk & Pelvic Mobility",
                        "duration": "20 minutes",
                        "frequency": "Daily",
                        "intensity": "Low",
                        "why_it_helps": "Supports circulation and gentle digestion.",
                        "precaution": "Maintain obstetrician clearance.",
                    }
                ]),
                lifestyle_notes="Pending obstetrician / doctor review.",
            )
        )

    if adult_prof and db.query(CarePlan).filter(CarePlan.patient_id == adult_prof.id).count() == 0:
        db.add(
            Assessment(
                patient_id=adult_prof.id,
                dominant_dosha="Pitta-Vata",
                vata_percentage=35.0,
                pitta_percentage=45.0,
                kapha_percentage=20.0,
                bmi=22.2,
                disease_risk_score=18.0,
                nutrition_score=76.0,
                sleep_score=72.0,
                ai_summary="Mild Pitta aggravation with secondary Vata stress.",
                ai_recommendations="Cooling home foods, evening breathwork, and Abdo Health gut protocol.",
            )
        )
        db.add(
            CarePlan(
                patient_id=adult_prof.id,
                created_by_user_id=adult_prof.user_id,
                approved_by_user_id=doc_prof.user_id,
                status="APPROVED",
                title="[Demo] Approved 30-Day Gut & Stress Recovery Plan",
                goal_tags_json=json.dumps(["gut_health", "stress", "sleep_support"]),
                regimen_json=json.dumps([
                    {
                        "time_of_day": "Morning (After Breakfast)",
                        "product_name": "Abdo Health",
                        "source": "COMPANY_CATALOG",
                        "prescription_required": False,
                        "category": "Prebiotic & probiotic gut health",
                        "dosage": "1 sachet daily with a glass of water",
                        "safety_status": "SAFE",
                        "safety_note": "No contraindications detected for current profile.",
                    }
                ]),
                pharmacy_regimen_json=json.dumps([
                    {
                        "time_of_day": "Evening (Before Bed)",
                        "product_name": "Magnesium Glycinate (Pharmacy Grade)",
                        "source": "PHARMACY_OTC",
                        "prescription_required": False,
                        "category": "Sleep & Muscle Relaxation",
                        "dosage": "200 mg 1 hour before bedtime",
                        "safety_status": "SAFE",
                        "safety_note": "Gentle non-laxative chelated magnesium.",
                    }
                ]),
                dietary_plan_json=json.dumps({
                    "foods_to_favor": ["Spiced Buttermilk (Takra)", "Yellow Moong Dal", "Chamomile Infusion"],
                    "foods_to_limit": ["Late caffeine", "Deep-fried spicy snacks"],
                }),
                recommended_exercises_json=json.dumps([
                    {
                        "name": "Post-Meal Gentle Walk + Nadi Shodhana",
                        "duration": "20 minutes",
                        "frequency": "Daily",
                        "intensity": "Low",
                        "why_it_helps": "Supports gut peristalsis and parasympathetic calm.",
                    }
                ]),
                seasonal_regimen="Pitta-Calming Daily Routine: Warm cooked lunch, cool chamomile evening tea.",
                specialist_notes="Dosha-matched Pitta-Vata meals configured.",
                doctor_review_notes="Approved for 30-day patient adherence tracking.",
                progress_json=json.dumps({"completed_days": [1, 2, 3], "checked_tasks": {"morning_herb": True}, "reminders_enabled": True}),
                approved_at=db.query(User).filter(User.id == doc_prof.user_id).first().created_at,
            )
        )
    db.commit()


def seed_database():
    if ACTIVE_DB_BACKEND == "postgresql":
        with engine.connect() as conn:
            conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector;"))
            conn.commit()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        res = ensure_seeded(db, force_reseed=True, include_demo_users=True)
        print(f"Seeded successfully: {res}")
    finally:
        db.close()


if __name__ == "__main__":
    try:
        seed_database()
    except Exception as exc:
        print(f"Failed to seed database: {exc}")
        sys.exit(1)
