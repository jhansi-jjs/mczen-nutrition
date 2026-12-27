from typing import List, Tuple
import numpy as np
from sqlalchemy.orm import Session
from database import ACTIVE_DB_BACKEND
from models import FoodGuidance, FoodItem, PharmacyProduct, Product, SkinHairSupplementProduct


def cosine_similarity(vec_a: List[float], vec_b: List[float]) -> float:
    if not vec_a or not vec_b:
        return 0.0
    a = np.asarray(vec_a, dtype=np.float32)
    b = np.asarray(vec_b, dtype=np.float32)
    denom = float(np.linalg.norm(a) * np.linalg.norm(b))
    if denom == 0.0:
        return 0.0
    score = float(np.dot(a, b) / denom)
    return round(max(0.0, min(1.0, score)), 4)


def _search_model(db: Session, model_cls, query_embedding: List[float], limit: int):
    if ACTIVE_DB_BACKEND == "postgresql" and db.bind and db.bind.dialect.name == "postgresql":
        distance_expr = model_cls.embedding.cosine_distance(query_embedding)
        rows = (
            db.query(model_cls, distance_expr.label("distance"))
            .filter(model_cls.embedding.isnot(None))
            .order_by(distance_expr)
            .limit(limit)
            .all()
        )
        return [(row, round(max(0.0, min(1.0, 1.0 - float(d))), 4)) for row, d in rows]

    all_rows = db.query(model_cls).all()
    scored = [(row, cosine_similarity(query_embedding, row.embedding or [])) for row in all_rows]
    scored.sort(key=lambda item: item[1], reverse=True)
    return scored[:limit]


def search_products(
    db: Session,
    query_embedding: List[float],
    limit: int = 3,
) -> List[Tuple[Product, float]]:
    return _search_model(db, Product, query_embedding, limit)


def search_pharmacy_products(
    db: Session,
    query_embedding: List[float],
    limit: int = 3,
) -> List[Tuple[PharmacyProduct, float]]:
    return _search_model(db, PharmacyProduct, query_embedding, limit)


def search_food_guidance(
    db: Session,
    query_embedding: List[float],
    limit: int = 2,
) -> List[Tuple[FoodGuidance, float]]:
    return _search_model(db, FoodGuidance, query_embedding, limit)


def search_foods(
    db: Session,
    query_embedding: List[float],
    limit: int = 4,
) -> List[Tuple[FoodItem, float]]:
    return _search_model(db, FoodItem, query_embedding, limit)


def search_skin_hair_supplements(
    db: Session,
    query_embedding: List[float],
    limit: int = 4,
) -> List[Tuple[SkinHairSupplementProduct, float]]:
    return _search_model(db, SkinHairSupplementProduct, query_embedding, limit)


def rank_by_goals_and_similarity(
    items: list,
    normalized_goals: List[str],
    query_embedding: List[float],
    limit: int,
    text_fields_fn,
) -> list:
    """
    Ranks Product / PharmacyProduct items using greedy goal-coverage diversity
    combined with exact tag overlap and vector cosine similarity.
    Prevents low-ID items from crowding out items matching specific added problems.
    """
    if not items:
        return []

    goal_set = {g.strip().lower().replace(" ", "_") for g in normalized_goals if g.strip()}
    precomputed = []
    for item in items:
        raw_tags = (getattr(item, "health_tags", None) or "").lower()
        tag_tokens = {t.strip().replace(" ", "_") for t in raw_tags.split(",") if t.strip()}
        exact_matches = {g for g in goal_set if g in tag_tokens or any(g in t for t in tag_tokens)}
        blob = text_fields_fn(item).lower()
        text_matches = {
            g for g in goal_set if g not in exact_matches and (g in blob or g.replace("_", " ") in blob)
        }
        cos_sim = cosine_similarity(query_embedding, getattr(item, "embedding", None) or [])
        precomputed.append(
            {
                "item": item,
                "exact": exact_matches,
                "text": text_matches,
                "cos": cos_sim,
            }
        )

    matched_pool = [c for c in precomputed if c["exact"] or c["text"]]
    if not matched_pool:
        precomputed.sort(key=lambda c: c["cos"], reverse=True)
        return [(c["item"], c["cos"]) for c in precomputed[:limit]]

    uncovered = set(goal_set)
    selected = []
    remaining = list(matched_pool)

    while remaining and len(selected) < limit:
        best_idx = 0
        best_score = -1.0
        for idx, cand in enumerate(remaining):
            uncov_exact = len(cand["exact"] & uncovered)
            uncov_text = len(cand["text"] & uncovered)
            score = (
                uncov_exact * 5.0
                + len(cand["exact"]) * 2.5
                + uncov_text * 1.5
                + len(cand["text"]) * 0.75
                + cand["cos"]
            )
            if score > best_score:
                best_score = score
                best_idx = idx

        chosen = remaining.pop(best_idx)
        uncovered -= chosen["exact"] | chosen["text"]
        selected.append((chosen["item"], round(best_score, 4)))

    return selected

