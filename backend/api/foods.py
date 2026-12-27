from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from api.deps import DOCTOR_ROLES, SPECIALIST_ROLES, require_roles
from core.ai import get_embedding
from database import get_db
from models import FoodItem, User, UserRole
from schemas import FoodItemCreate, FoodItemResponse
from services.audit_service import log_audit

router = APIRouter(prefix="/foods", tags=["Foods & Nutrition KB"])


@router.get("", response_model=List[FoodItemResponse])
def list_foods(
    search: Optional[str] = None,
    food_group: Optional[str] = None,
    prakriti: Optional[str] = None,
    biomarker: Optional[str] = None,
    glycemic_load: Optional[str] = None,
    skip: int = 0,
    limit: int = Query(default=250, le=500),
    db: Session = Depends(get_db),
):
    """Returns IFCT / USDA-modeled Indian & global food items with nutritional and Dosha properties."""
    query = db.query(FoodItem)
    if food_group:
        query = query.filter(FoodItem.food_group.ilike(f"%{food_group}%"))
    if glycemic_load:
        query = query.filter(FoodItem.glycemic_load.ilike(f"%{glycemic_load}%"))
    items = query.order_by(FoodItem.id.asc()).all()

    if search:
        s = search.strip().lower()
        items = [
            f for f in items
            if s in f.name.lower()
            or s in (f.target_biomarkers or "").lower()
            or s in (f.clinical_notes or "").lower()
            or s in (f.food_group or "").lower()
        ]
    if prakriti:
        p = prakriti.strip().lower()
        if p == "vata":
            items = [f for f in items if "pacif" in (f.vata_effect or "").lower() or "vata" in (f.prakriti_suitability or "").lower()]
        elif p == "pitta":
            items = [f for f in items if "pacif" in (f.pitta_effect or "").lower() or "pitta" in (f.prakriti_suitability or "").lower()]
        elif p == "kapha":
            items = [f for f in items if "pacif" in (f.kapha_effect or "").lower() or "kapha" in (f.prakriti_suitability or "").lower()]
    if biomarker:
        b = biomarker.strip().lower().replace("_", " ")
        items = [
            f for f in items
            if b in (f.target_biomarkers or "").lower() or b in (f.clinical_notes or "").lower()
        ]

    return items[skip : skip + limit]


@router.post("", response_model=FoodItemResponse, status_code=status.HTTP_201_CREATED)
def create_food_item(
    payload: FoodItemCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*(DOCTOR_ROLES | SPECIALIST_ROLES))),
):
    embed_text = (
        f"Food: {payload.name} ({payload.food_group}). "
        f"Prakriti: {payload.prakriti_suitability or ''}. Biomarkers: {payload.target_biomarkers or ''}. "
        f"Notes: {payload.clinical_notes or ''}."
    )
    row = FoodItem(
        **payload.model_dump(),
        embedding=get_embedding(embed_text, allow_offline_fallback=True),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    log_audit(db, current_user, "FOOD_ITEM_CREATED", "food_item", str(row.id), {"name": row.name})
    return row


@router.delete("/{food_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_food_item(
    food_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*(DOCTOR_ROLES | SPECIALIST_ROLES))),
):
    row = db.query(FoodItem).filter(FoodItem.id == food_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Food item not found")
    db.delete(row)
    db.commit()
    log_audit(db, current_user, "FOOD_ITEM_DELETED", "food_item", str(food_id))
