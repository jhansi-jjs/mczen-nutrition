from typing import List, Tuple
import numpy as np
from sqlalchemy.orm import Session
from database import ACTIVE_DB_BACKEND
from models import FoodGuidance, Product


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


def search_products(
    db: Session,
    query_embedding: List[float],
    limit: int = 3,
) -> List[Tuple[Product, float]]:
    """
    Returns top-k Products ordered by cosine similarity (1 - cosine_distance).
    Supports both PostgreSQL/pgvector and SQLite/NumPy cleanly.
    """
    if ACTIVE_DB_BACKEND == "postgresql" and db.bind and db.bind.dialect.name == "postgresql":
        distance_expr = Product.embedding.cosine_distance(query_embedding)
        rows = (
            db.query(Product, distance_expr.label("distance"))
            .filter(Product.embedding.isnot(None))
            .order_by(distance_expr)
            .limit(limit)
            .all()
        )
        return [(p, round(max(0.0, min(1.0, 1.0 - float(d))), 4)) for p, d in rows]

    all_products = db.query(Product).all()
    scored: List[Tuple[Product, float]] = []
    for p in all_products:
        sim = cosine_similarity(query_embedding, p.embedding or [])
        scored.append((p, sim))
    scored.sort(key=lambda item: item[1], reverse=True)
    return scored[:limit]


def search_food_guidance(
    db: Session,
    query_embedding: List[float],
    limit: int = 2,
) -> List[Tuple[FoodGuidance, float]]:
    """
    Returns top-k FoodGuidance entries ordered by cosine similarity.
    """
    if ACTIVE_DB_BACKEND == "postgresql" and db.bind and db.bind.dialect.name == "postgresql":
        distance_expr = FoodGuidance.embedding.cosine_distance(query_embedding)
        rows = (
            db.query(FoodGuidance, distance_expr.label("distance"))
            .filter(FoodGuidance.embedding.isnot(None))
            .order_by(distance_expr)
            .limit(limit)
            .all()
        )
        return [(fg, round(max(0.0, min(1.0, 1.0 - float(d))), 4)) for fg, d in rows]

    all_foods = db.query(FoodGuidance).all()
    scored: List[Tuple[FoodGuidance, float]] = []
    for fg in all_foods:
        sim = cosine_similarity(query_embedding, fg.embedding or [])
        scored.append((fg, sim))
    scored.sort(key=lambda item: item[1], reverse=True)
    return scored[:limit]
