import json
import os
import sys
from sqlalchemy import text
from sqlalchemy.orm import Session
from core.ai import get_embedding
from core.logging import logger
from database import ACTIVE_DB_BACKEND, Base, SessionLocal, engine
from models import FoodGuidance, PharmacyProduct, Product


def ensure_seeded(db: Session, force_reseed: bool = False) -> dict:
    """
    Idempotently seeds Company Products, Pharmacy Medicines/Supplements, and FoodGuidance
    from backend/data JSON files. Excludes dosha_general_guidance from FoodGuidance vector table.
    """
    existing_products = db.query(Product).count()
    existing_pharmacy = db.query(PharmacyProduct).count()
    existing_food = db.query(FoodGuidance).count()

    if not force_reseed and existing_products > 0 and existing_pharmacy > 0 and existing_food > 0:
        return {
            "products": existing_products,
            "pharmacy_products": existing_pharmacy,
            "food_guidance": existing_food,
            "reseeded": False,
        }

    if force_reseed:
        db.query(Product).delete()
        db.query(PharmacyProduct).delete()
        db.query(FoodGuidance).delete()
        db.commit()

    base_dir = os.path.dirname(os.path.abspath(__file__))
    products_path = os.path.join(base_dir, "data", "mczen_products_dataset.json")
    pharmacy_path = os.path.join(base_dir, "data", "pharmacy_catalog_dataset.json")
    food_path = os.path.join(base_dir, "data", "food_recommendations_dataset.json")

    seeded_products = 0
    seeded_pharmacy = 0
    seeded_foods = 0

    if existing_products == 0 or force_reseed:
        if os.path.exists(products_path):
            with open(products_path, "r", encoding="utf-8") as f:
                products_list = json.load(f).get("products", [])
            for p in products_list:
                name = p.get("name")
                category = p.get("category", "")
                form = p.get("form", "")
                pack_size = p.get("pack_size", "")
                brand_line = p.get("brand_line", "")
                ingredients_raw = p.get("ingredients", [])
                if isinstance(ingredients_raw, list):
                    ingredients_str = ", ".join(
                        f"{i.get('name')} ({i.get('amount')})"
                        for i in ingredients_raw
                        if isinstance(i, dict)
                    )
                else:
                    ingredients_str = str(ingredients_raw)

                benefits_str = "; ".join(p.get("benefits", [])) if isinstance(p.get("benefits"), list) else str(p.get("benefits", ""))
                usage_str = p.get("usage", "")
                warnings_str = "; ".join(p.get("warnings", [])) if isinstance(p.get("warnings"), list) else str(p.get("warnings", ""))
                health_tags_str = ", ".join(p.get("health_tags", [])) if isinstance(p.get("health_tags"), list) else str(p.get("health_tags", ""))

                description = p.get("description") or (
                    f"{name} ({brand_line}) is a {category.lower()} supplied as {form}"
                    + (f" ({pack_size})" if pack_size else "")
                    + "."
                )
                why_to_use = p.get("why_to_use") or (
                    f"Recommended for {health_tags_str.replace('_', ' ')}: {benefits_str}"
                )

                embed_text = (
                    f"Product: {name}. Description: {description}. Category: {category}. "
                    f"Why to use: {why_to_use}. Benefits: {benefits_str}. Ingredients: {ingredients_str}. Tags: {health_tags_str}."
                )
                vector = get_embedding(embed_text, allow_offline_fallback=True)

                db.add(
                    Product(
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
                        embedding=vector,
                    )
                )
                seeded_products += 1
            db.commit()

    if existing_pharmacy == 0 or force_reseed:
        if os.path.exists(pharmacy_path):
            with open(pharmacy_path, "r", encoding="utf-8") as f:
                pharm_list = json.load(f).get("pharmacy_products", [])
            for pp in pharm_list:
                embed_text = (
                    f"Pharmacy Medicine/Supplement: {pp.get('name')} ({pp.get('generic_name')}). "
                    f"Class: {pp.get('drug_class')}. Category: {pp.get('category')}. "
                    f"Description: {pp.get('description')}. Ingredients: {pp.get('active_ingredients')}. "
                    f"Why to use: {pp.get('why_to_use')}. Tags: {pp.get('health_tags')}."
                )
                vector = get_embedding(embed_text, allow_offline_fallback=True)
                db.add(
                    PharmacyProduct(
                        name=pp.get("name"),
                        generic_name=pp.get("generic_name"),
                        drug_class=pp.get("drug_class"),
                        category=pp.get("category"),
                        prescription_required=bool(pp.get("prescription_required", False)),
                        source_database=pp.get("source_database"),
                        description=pp.get("description"),
                        active_ingredients=pp.get("active_ingredients"),
                        why_to_use=pp.get("why_to_use"),
                        typical_regimen=pp.get("typical_regimen"),
                        warnings=pp.get("warnings"),
                        health_tags=pp.get("health_tags"),
                        embedding=vector,
                    )
                )
                seeded_pharmacy += 1
            db.commit()

    if existing_food == 0 or force_reseed:
        if os.path.exists(food_path):
            with open(food_path, "r", encoding="utf-8") as f:
                food_list = json.load(f).get("food_guidance", [])
            for fg in food_list:
                tag = fg.get("health_tag")
                favor_str = "; ".join(fg.get("foods_to_favor", [])) if isinstance(fg.get("foods_to_favor"), list) else str(fg.get("foods_to_favor", ""))
                limit_str = "; ".join(fg.get("foods_to_limit", [])) if isinstance(fg.get("foods_to_limit"), list) else str(fg.get("foods_to_limit", ""))
                rel_prods_str = ", ".join(fg.get("related_products", [])) if isinstance(fg.get("related_products"), list) else str(fg.get("related_products", ""))

                embed_text = f"Health Tag: {tag}. Foods to favor: {favor_str}. Foods to limit: {limit_str}. Related products: {rel_prods_str}."
                vector = get_embedding(embed_text, allow_offline_fallback=True)

                db.add(
                    FoodGuidance(
                        health_tag=tag,
                        foods_to_favor=favor_str,
                        foods_to_limit=limit_str,
                        related_products=rel_prods_str,
                        embedding=vector,
                    )
                )
                seeded_foods += 1
            db.commit()

    logger.info(
        "Knowledge base ready (%s company products, %s pharmacy products, %s food guidance entries)",
        seeded_products or existing_products,
        seeded_pharmacy or existing_pharmacy,
        seeded_foods or existing_food,
    )
    return {
        "products": seeded_products or existing_products,
        "pharmacy_products": seeded_pharmacy or existing_pharmacy,
        "food_guidance": seeded_foods or existing_food,
        "reseeded": True,
    }


def seed_database():
    if ACTIVE_DB_BACKEND == "postgresql":
        with engine.connect() as conn:
            conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector;"))
            conn.commit()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        res = ensure_seeded(db, force_reseed=True)
        print(f"Seeded successfully: {res}")
    finally:
        db.close()


if __name__ == "__main__":
    try:
        seed_database()
    except Exception as exc:
        print(f"Failed to seed database: {exc}")
        sys.exit(1)
