from datetime import timedelta
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from api.deps import get_current_active_user
from core.config import settings
from core.security import create_access_token, get_password_hash, verify_password
from database import get_db
from models import PatientProfile, User
from schemas import (
    PatientProfileResponse,
    PatientSafetyProfileUpdate,
    Token,
    UserCreate,
    UserResponse,
)
from services.audit_service import log_audit

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(user_in: UserCreate, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == user_in.email).first()
    if existing:
        raise HTTPException(
            status_code=400,
            detail="The user with this email already exists in the system.",
        )

    user = User(
        email=user_in.email,
        hashed_password=get_password_hash(user_in.password),
        role=user_in.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    profile = PatientProfile(
        user_id=user.id,
        full_name=user_in.full_name or user.email.split("@")[0],
    )
    db.add(profile)
    db.commit()
    db.refresh(user)

    log_audit(db, user, "USER_REGISTERED", "user", str(user.id), {"role": user.role.value})
    return user


@router.post("/login", response_model=Token)
def login(db: Session = Depends(get_db), form_data: OAuth2PasswordRequestForm = Depends()):
    user = db.query(User).filter(User.email == form_data.username).first()
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(status_code=400, detail="Incorrect email or password")

    if not user.is_active:
        raise HTTPException(status_code=400, detail="Inactive user")

    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.email, "role": user.role.value},
        expires_delta=access_token_expires,
    )
    log_audit(db, user, "USER_LOGIN", "user", str(user.id))
    return {"access_token": access_token, "token_type": "bearer"}


@router.get("/me", response_model=UserResponse)
def read_users_me(current_user: User = Depends(get_current_active_user)):
    return current_user


@router.put("/me/profile", response_model=PatientProfileResponse)
def update_my_profile(
    payload: PatientSafetyProfileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    profile = current_user.patient_profile
    if not profile:
        raise HTTPException(status_code=404, detail="Patient profile not found")

    update_data = payload.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(profile, field, value)

    if profile.height and profile.weight:
        h_m = profile.height / 100.0
        profile.bmi = round(profile.weight / (h_m * h_m), 2)

    db.commit()
    db.refresh(profile)
    log_audit(db, current_user, "PROFILE_UPDATED", "patient_profile", str(profile.id))
    return profile
