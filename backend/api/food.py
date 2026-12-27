from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from api.deps import DOCTOR_ROLES, SPECIALIST_ROLES, require_roles
from core.ai import get_embedding
from database import get_db
from models import FoodGuidance, User, UserRole
from schemas import FoodGuidanceCreate, FoodGuidanceResponse
from services.audit_service import log_audit

router = APIRouter(prefix="/food-guidance", tags=["Food & Nutrition Guidance"])


@router.get("", response_model=List[FoodGuidanceResponse])
@router.get("/", response_model=List[FoodGuidanceResponse])
def get_food_guidance(tag: Optional[str] = None, db: Session = Depends(get_db)):
    """Returns nutritional and dietary food guidance, optionally filtered by health_tag."""
    query = db.query(FoodGuidance)
    if tag:
        query = query.filter(FoodGuidance.health_tag == tag)
    return query.order_by(FoodGuidance.id.asc()).all()


@router.post("", response_model=FoodGuidanceResponse, status_code=status.HTTP_201_CREATED)
def create_food_guidance(
    payload: FoodGuidanceCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*(DOCTOR_ROLES | SPECIALIST_ROLES))),
):
    embed_text = (
        f"Health Tag: {payload.health_tag}. Foods to favor: {payload.foods_to_favor}. "
        f"Foods to limit: {payload.foods_to_limit}. Related products: {payload.related_products or ''}."
    )
    fg = FoodGuidance(
        **payload.model_dump(),
        embedding=get_embedding(embed_text, allow_offline_fallback=True),
    )
    db.add(fg)
    db.commit()
    db.refresh(fg)
    log_audit(db, current_user, "FOOD_GUIDANCE_CREATED", "food_guidance", str(fg.id))
    return fg


@router.delete("/{guidance_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_food_guidance(
    guidance_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*(DOCTOR_ROLES | SPECIALIST_ROLES))),
):
    fg = db.query(FoodGuidance).filter(FoodGuidance.id == guidance_id).first()
    if not fg:
        raise HTTPException(status_code=404, detail="Food guidance entry not found")
    db.delete(fg)
    db.commit()
    log_audit(db, current_user, "FOOD_GUIDANCE_DELETED", "food_guidance", str(guidance_id))
