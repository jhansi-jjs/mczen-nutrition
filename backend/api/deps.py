from typing import Optional
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session
from core.config import settings
from database import get_db
from models import PatientProfile, User, UserRole
from schemas import TokenData

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="auth/login")

DOCTOR_ROLES = {UserRole.DOCTOR}
SPECIALIST_ROLES = {UserRole.SPECIALIST, UserRole.NUTRITIONIST}
CLINICIAN_ROLES = DOCTOR_ROLES | SPECIALIST_ROLES


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        email: str = payload.get("sub")
        if email is None:
            raise credentials_exception
        token_data = TokenData(email=email)
    except JWTError:
        raise credentials_exception

    user = db.query(User).filter(User.email == token_data.email).first()
    if user is None:
        raise credentials_exception
    return user


def get_current_active_user(current_user: User = Depends(get_current_user)) -> User:
    if not current_user.is_active:
        raise HTTPException(status_code=400, detail="Inactive user")
    return current_user


def require_roles(*allowed_roles: UserRole):
    def _role_guard(current_user: User = Depends(get_current_active_user)) -> User:
        effective_allowed = set(allowed_roles)
        if UserRole.SPECIALIST in effective_allowed:
            effective_allowed.add(UserRole.NUTRITIONIST)
        if current_user.role not in effective_allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this clinical portal action.",
            )
        return current_user

    return _role_guard


def resolve_target_patient_profile(
    db: Session,
    current_user: User,
    requested_patient_id: Optional[int] = None,
) -> PatientProfile:
    """
    Enforces strict per-patient data scoping:
    - Patients can only access their own PatientProfile.
    - Clinicians (Doctor/Nutritionist/Admin) may specify a patient_id.
    """
    if requested_patient_id is None:
        if current_user.patient_profile is None:
            raise HTTPException(status_code=404, detail="Patient profile not found")
        return current_user.patient_profile

    if current_user.role == UserRole.PATIENT:
        if not current_user.patient_profile or current_user.patient_profile.id != requested_patient_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Patients can only access their own health records.",
            )
        return current_user.patient_profile

    if current_user.role not in CLINICIAN_ROLES:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")

    profile = db.query(PatientProfile).filter(PatientProfile.id == requested_patient_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Target patient profile not found")
    return profile
