from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from api.deps import DOCTOR_ROLES, SPECIALIST_ROLES, require_roles
from core.ai import get_embedding
from core.config import settings
from database import ACTIVE_DB_BACKEND, get_db
from models import Product, User, UserRole
from schemas import ProductCreate, ProductResponse, ProductUpdate, SystemStatusResponse
from seed_knowledge import ensure_seeded
from services.audit_service import log_audit

router = APIRouter(tags=["Products & System"])


def _build_product_embedding(p: Product) -> List[float]:
    embed_text = (
        f"Product: {p.name}. Category: {p.category or ''}. "
        f"Benefits: {p.benefits or ''}. Ingredients: {p.ingredients or ''}. Tags: {p.health_tags or ''}."
    )
    return get_embedding(embed_text, allow_offline_fallback=True)


@router.get("/products", response_model=List[ProductResponse])
def get_products(db: Session = Depends(get_db)):
    """Returns all Ayurvedic products/formulations from the database (zero pricing fields)."""
    return db.query(Product).order_by(Product.id.asc()).all()


@router.post("/products", response_model=ProductResponse, status_code=status.HTTP_201_CREATED)
def create_product(
    payload: ProductCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*(DOCTOR_ROLES | SPECIALIST_ROLES))),
):
    prod = Product(**payload.model_dump())
    prod.embedding = _build_product_embedding(prod)
    db.add(prod)
    db.commit()
    db.refresh(prod)
    log_audit(db, current_user, "PRODUCT_CREATED", "product", str(prod.id), {"name": prod.name})
    return prod


@router.put("/products/{product_id}", response_model=ProductResponse)
def update_product(
    product_id: int,
    payload: ProductUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*(DOCTOR_ROLES | SPECIALIST_ROLES))),
):
    prod = db.query(Product).filter(Product.id == product_id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(prod, field, val)
    prod.embedding = _build_product_embedding(prod)
    db.commit()
    db.refresh(prod)
    log_audit(db, current_user, "PRODUCT_UPDATED", "product", str(prod.id))
    return prod


@router.delete("/products/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*(DOCTOR_ROLES | SPECIALIST_ROLES))),
):
    prod = db.query(Product).filter(Product.id == product_id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found")
    db.delete(prod)
    db.commit()
    log_audit(db, current_user, "PRODUCT_DELETED", "product", str(product_id))


@router.post("/products/reindex")
def reindex_knowledge_base(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*(DOCTOR_ROLES | SPECIALIST_ROLES))),
):
    res = ensure_seeded(db, force_reseed=True)
    log_audit(db, current_user, "KNOWLEDGE_REINDEXED", "knowledge_base", "all", res)
    return {"message": "Knowledge base re-indexed successfully", **res}


@router.get("/system/status", response_model=SystemStatusResponse)
def get_system_status():
    fallbacks = []
    if settings.GROQ_API_KEY:
        fallbacks.append(settings.GROQ_MODEL)
    if settings.OPENAI_API_KEY:
        fallbacks.append(settings.OPENAI_MODEL)
    return SystemStatusResponse(
        active_model=settings.GEMINI_MODEL,
        fallback_models=fallbacks,
        db_backend=ACTIVE_DB_BACKEND,
        status="healthy",
        version=settings.APP_VERSION,
    )
