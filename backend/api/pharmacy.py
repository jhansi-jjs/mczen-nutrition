from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from api.deps import require_roles
from core.ai import get_embedding
from database import get_db
from models import PharmacyProduct, User, UserRole
from schemas import PharmacyProductCreate, PharmacyProductResponse
from services.audit_service import log_audit

router = APIRouter(prefix="/pharmacy-products", tags=["Pharmacy Medicines & Supplements"])


@router.get("", response_model=List[PharmacyProductResponse])
def list_pharmacy_products(
    tag: Optional[str] = None,
    prescription_required: Optional[bool] = None,
    db: Session = Depends(get_db),
):
    """Returns pharmacy OTC supplements and prescription medicine references (zero pricing)."""
    query = db.query(PharmacyProduct)
    if prescription_required is not None:
        query = query.filter(PharmacyProduct.prescription_required == prescription_required)
    items = query.order_by(PharmacyProduct.id.asc()).all()
    if tag:
        t = tag.strip().lower()
        items = [i for i in items if t in (i.health_tags or "").lower() or t in (i.category or "").lower()]
    return items


@router.post("", response_model=PharmacyProductResponse, status_code=status.HTTP_201_CREATED)
def create_pharmacy_product(
    payload: PharmacyProductCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
):
    embed_text = (
        f"Pharmacy Medicine/Supplement: {payload.name} ({payload.generic_name or ''}). "
        f"Description: {payload.description or ''}. Ingredients: {payload.active_ingredients or ''}. "
        f"Why to use: {payload.why_to_use or ''}. Tags: {payload.health_tags or ''}."
    )
    row = PharmacyProduct(
        **payload.model_dump(),
        embedding=get_embedding(embed_text, allow_offline_fallback=True),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    log_audit(db, current_user, "PHARMACY_PRODUCT_CREATED", "pharmacy_product", str(row.id))
    return row


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_pharmacy_product(
    item_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
):
    row = db.query(PharmacyProduct).filter(PharmacyProduct.id == item_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Pharmacy item not found")
    db.delete(row)
    db.commit()
    log_audit(db, current_user, "PHARMACY_PRODUCT_DELETED", "pharmacy_product", str(item_id))
