from typing import List, Tuple
import numpy as np
from sqlalchemy.orm import Session
from database import ACTIVE_DB_BACKEND
from models import FoodGuidance, PharmacyProduct, Product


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
