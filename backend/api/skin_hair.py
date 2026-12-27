import json
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from api.deps import DOCTOR_ROLES, SPECIALIST_ROLES, get_current_active_user, require_roles, resolve_target_patient_profile
from core.ai import get_embedding
from core.config import settings
from database import get_db
from models import LabReport, PatientProfile, SkinHairSupplementProduct, User, UserRole
from schemas import (
    SafetyGateResponse,
    SkinHairSafetyCheckRequest,
    SkinHairSupplementCreate,
    SkinHairSupplementResponse,
)
from services.audit_service import log_audit
from services.safety_service import (
    check_routine_layering_and_safety,
    evaluate_query_safety_gate,
    evaluate_skin_hair_item_safety,
)

router = APIRouter(prefix="/skin-hair-supplements", tags=["Skin, Hair & Oral Supplements"])

_optional_bearer = HTTPBearer(auto_error=False)


def _get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_optional_bearer),
    db: Session = Depends(get_db),
) -> Optional[User]:
    if not credentials or not credentials.credentials:
        return None
    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
        )
        email = payload.get("sub")
        if not email:
            return None
        return db.query(User).filter(User.email == email).first()
    except JWTError:
        return None


def _serialize_item(
    item: SkinHairSupplementProduct,
    db: Session,
    profile: Optional[PatientProfile],
    lab_reports: Optional[List[LabReport]],
) -> SkinHairSupplementResponse:
    try:
        actives = json.loads(item.key_active_ingredients_json or "[]")
    except Exception:
        actives = []

    safety_status = None
    safety_reason = None
    if profile is not None:
        alert = evaluate_skin_hair_item_safety(db, item, profile, lab_reports=lab_reports)
        safety_status = alert.severity
        safety_reason = alert.reason

    return SkinHairSupplementResponse(
        id=item.id,
        brand=item.brand,
        product_name=item.product_name,
        category=item.category,
        sub_category=item.sub_category,
        is_pharmacy_grade=bool(item.is_pharmacy_grade),
        form_factor=item.form_factor,
        key_active_ingredients=actives,
        suitable_for=item.suitable_for,
        safety_notes=item.safety_notes,
        usage_timing=item.usage_timing,
        safety_status=safety_status,
        safety_reason=safety_reason,
    )


@router.get("/brands", response_model=List[str])
def list_brands(
    category: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """Returns sorted unique brands across Dermocosmetics, Everyday Skincare, Haircare & Oral Supplements."""
    query = db.query(SkinHairSupplementProduct.brand).distinct()
    if category:
        query = query.filter(SkinHairSupplementProduct.category == category.strip().lower())
    brands = sorted({row[0] for row in query.all() if row[0]})
    return brands


@router.get("", response_model=List[SkinHairSupplementResponse])
def list_skin_hair_supplements(
    search: Optional[str] = None,
    category: Optional[str] = None,
    sub_category: Optional[str] = None,
    brand: Optional[str] = None,
    is_pharmacy_grade: Optional[bool] = None,
    form_factor: Optional[str] = None,
    active_ingredient: Optional[str] = None,
    suitable_for: Optional[str] = None,
    patient_id: Optional[int] = None,
    skip: int = 0,
    limit: int = Query(default=600, le=1000),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(_get_optional_user),
):
    """
    Lists Dermocosmetic, Skincare, Haircare & Oral Supplement products (Zero-pricing).
    When called with an authenticated Patient or Clinician (+patient_id), automatically screens
    every product against pregnancy, pediatric age, drug-supplement, sensitivity, and lab panels.
    """
    query = db.query(SkinHairSupplementProduct)
    if category:
        query = query.filter(SkinHairSupplementProduct.category == category.strip().lower())
    if brand:
        query = query.filter(SkinHairSupplementProduct.brand.ilike(f"%{brand.strip()}%"))
    if sub_category:
        query = query.filter(SkinHairSupplementProduct.sub_category.ilike(f"%{sub_category.strip()}%"))
    if is_pharmacy_grade is not None:
        query = query.filter(SkinHairSupplementProduct.is_pharmacy_grade.is_(is_pharmacy_grade))
    if form_factor:
        query = query.filter(SkinHairSupplementProduct.form_factor.ilike(f"%{form_factor.strip()}%"))

    rows = query.order_by(SkinHairSupplementProduct.id.asc()).all()

    if search:
        s = search.strip().lower()
        rows = [
            r
            for r in rows
            if s in r.brand.lower()
            or s in r.product_name.lower()
            or s in (r.sub_category or "").lower()
            or s in (r.key_active_ingredients_json or "").lower()
            or s in (r.suitable_for or "").lower()
            or s in (r.safety_notes or "").lower()
        ]
    if active_ingredient:
        ai = active_ingredient.strip().lower()
        rows = [r for r in rows if ai in (r.key_active_ingredients_json or "").lower()]
    if suitable_for:
        sf = suitable_for.strip().lower()
        rows = [r for r in rows if sf in (r.suitable_for or "").lower()]

    target_profile: Optional[PatientProfile] = None
    patient_labs: Optional[List[LabReport]] = None
    if current_user is not None:
        if patient_id is not None or current_user.role == UserRole.PATIENT:
            try:
                target_profile = resolve_target_patient_profile(db, current_user, patient_id)
                patient_labs = (
                    db.query(LabReport)
                    .filter(LabReport.patient_id == target_profile.id)
                    .order_by(LabReport.created_at.desc())
                    .limit(5)
                    .all()
                )
            except HTTPException:
                target_profile = None

    sliced = rows[skip : skip + limit]
    return [_serialize_item(r, db, target_profile, patient_labs) for r in sliced]


@router.post("/safety-check", response_model=SafetyGateResponse)
def check_skin_hair_routine_safety(
    payload: SkinHairSafetyCheckRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """
    Deterministic Pre-LLM Skin, Hair & Oral Supplement Routine Checker.
    Evaluates selected products + free-text actives against pregnancy, pediatric age,
    drug-nutrient spacing/interactions, layering conflicts, sensitive skin & Ferritin/D3/B12/TSH labs.
    """
    profile = resolve_target_patient_profile(db, current_user, payload.patient_id)
    labs = (
        db.query(LabReport)
        .filter(LabReport.patient_id == profile.id)
        .order_by(LabReport.created_at.desc())
        .limit(5)
        .all()
    )

    items: List[SkinHairSupplementProduct] = []
    if payload.product_ids:
        items = (
            db.query(SkinHairSupplementProduct)
            .filter(SkinHairSupplementProduct.id.in_(payload.product_ids))
            .all()
        )

    overall_status, blocked, alerts = check_routine_layering_and_safety(
        db,
        items=items,
        profile=profile,
        lab_reports=labs,
        query_text=payload.query_text,
    )

    if payload.query_text:
        q_status, q_blocked, q_alerts = evaluate_query_safety_gate(db, payload.query_text, profile)
        for qa in q_alerts:
            if not any(a.rule_code == qa.rule_code and a.product_name == qa.product_name for a in alerts):
                alerts.append(qa)
        if q_blocked:
            blocked = True
            overall_status = "CONTRAINDICATED"
        elif q_status == "CAUTION" and overall_status == "SAFE":
            overall_status = "CAUTION"

    log_audit(
        db,
        current_user,
        "SKIN_HAIR_SAFETY_CHECK",
        "patient_profile",
        str(profile.id),
        {"product_ids": payload.product_ids, "overall_status": overall_status},
    )
    return SafetyGateResponse(overall_status=overall_status, blocked=blocked, alerts=alerts)


@router.post("", response_model=SkinHairSupplementResponse, status_code=status.HTTP_201_CREATED)
def create_skin_hair_item(
    payload: SkinHairSupplementCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*(DOCTOR_ROLES | SPECIALIST_ROLES))),
):
    actives_str = ", ".join(payload.key_active_ingredients or [])
    embed_text = (
        f"Brand: {payload.brand} | Product: {payload.product_name} | "
        f"Category: {payload.category} ({payload.sub_category or ''}) | "
        f"Active Ingredients: {actives_str} | Suitable For: {payload.suitable_for or ''} | "
        f"Safety Notes: {payload.safety_notes or ''}"
    )
    row = SkinHairSupplementProduct(
        brand=payload.brand,
        product_name=payload.product_name,
        category=payload.category.strip().lower(),
        sub_category=payload.sub_category,
        is_pharmacy_grade=payload.is_pharmacy_grade,
        form_factor=payload.form_factor,
        key_active_ingredients_json=json.dumps(payload.key_active_ingredients or []),
        suitable_for=payload.suitable_for,
        safety_notes=payload.safety_notes,
        usage_timing=payload.usage_timing,
        embedding=get_embedding(embed_text, allow_offline_fallback=True),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    log_audit(
        db,
        current_user,
        "SKIN_HAIR_ITEM_CREATED",
        "skin_hair_supplement",
        str(row.id),
        {"brand": row.brand, "product_name": row.product_name},
    )
    return _serialize_item(row, db, None, None)


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_skin_hair_item(
    item_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*(DOCTOR_ROLES | SPECIALIST_ROLES))),
):
    row = db.query(SkinHairSupplementProduct).filter(SkinHairSupplementProduct.id == item_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Product not found")
    db.delete(row)
    db.commit()
    log_audit(db, current_user, "SKIN_HAIR_ITEM_DELETED", "skin_hair_supplement", str(item_id))
