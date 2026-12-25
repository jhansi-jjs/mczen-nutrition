import enum
from sqlalchemy import Boolean, Column, DateTime, Enum, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base, EmbeddingVector


class UserRole(str, enum.Enum):
    ADMIN = "ADMIN"
    DOCTOR = "DOCTOR"
    NUTRITIONIST = "NUTRITIONIST"
    PATIENT = "PATIENT"
    RECEPTIONIST = "RECEPTIONIST"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    role = Column(Enum(UserRole), nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    patient_profile = relationship("PatientProfile", back_populates="user", uselist=False)
    chat_sessions = relationship(
        "ChatSession",
        back_populates="user",
        foreign_keys="ChatSession.user_id",
    )


class PatientProfile(Base):
    __tablename__ = "patient_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True)
    full_name = Column(String, nullable=False)
    age = Column(Integer, nullable=True)
    gender = Column(String, nullable=True)
    height = Column(Float, nullable=True)  # in cm
    weight = Column(Float, nullable=True)  # in kg
    bmi = Column(Float, nullable=True)
    blood_group = Column(String, nullable=True)
    occupation = Column(String, nullable=True)

    # Ayurvedic constitutional metrics (nullable until real assessment is completed)
    dosha = Column(String, nullable=True)
    vata_percentage = Column(Float, nullable=True)
    pitta_percentage = Column(Float, nullable=True)
    kapha_percentage = Column(Float, nullable=True)

    # Clinical safety & contraindication attributes
    allergies = Column(Text, nullable=True)
    current_medications = Column(Text, nullable=True)
    chronic_conditions = Column(Text, nullable=True)
    is_pregnant_or_nursing = Column(Boolean, default=False)
    caffeine_sensitive = Column(Boolean, default=False)

    # Status metrics
    health_score = Column(Integer, nullable=True)
    stress_level = Column(String, nullable=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    user = relationship("User", back_populates="patient_profile")
    assessments = relationship("Assessment", back_populates="patient", order_by="Assessment.created_at.desc()")
    lab_reports = relationship("LabReport", back_populates="patient", order_by="LabReport.created_at.desc()")
    care_plans = relationship("CarePlan", back_populates="patient", order_by="CarePlan.created_at.desc()")
    clinical_notes = relationship("ClinicalNote", back_populates="patient", order_by="ClinicalNote.created_at.desc()")


class Product(Base):
    """
    McZEN / Healtheek Global Product Catalog Knowledge Base.
    Note: Zero-pricing policy enforced — no MRP, DP, IP, or retail pricing stored or exposed.
    """
    __tablename__ = "products"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True, nullable=False)
    brand_line = Column(String, nullable=True)
    manufacturer = Column(String, nullable=True)
    category = Column(String, nullable=True)
    form = Column(String, nullable=True)
    pack_size = Column(String, nullable=True)
    description = Column(Text, nullable=True)
    ingredients = Column(Text, nullable=True)
    benefits = Column(Text, nullable=True)
    why_to_use = Column(Text, nullable=True)
    dosage = Column(Text, nullable=True)
    usage = Column(Text, nullable=True)
    warnings = Column(Text, nullable=True)
    health_tags = Column(Text, nullable=True)
    side_effects = Column(Text, nullable=True)
    image_url = Column(String, nullable=True)

    embedding = Column(EmbeddingVector(3072))


class PharmacyProduct(Base):
    """
    Standard Pharmacy OTC Supplements & Prescription Medicines Database.
    Zero-pricing policy enforced — strictly clinical/educational.
    """
    __tablename__ = "pharmacy_products"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True, nullable=False)
    generic_name = Column(String, nullable=True)
    drug_class = Column(String, nullable=True)
    category = Column(String, nullable=True)
    prescription_required = Column(Boolean, default=False)
    source_database = Column(String, nullable=True)
    description = Column(Text, nullable=True)
    active_ingredients = Column(Text, nullable=True)
    why_to_use = Column(Text, nullable=True)
    typical_regimen = Column(Text, nullable=True)
    warnings = Column(Text, nullable=True)
    health_tags = Column(Text, nullable=True)

    embedding = Column(EmbeddingVector(3072))


class FoodGuidance(Base):
    """
    General Nutritional & Dietary Recommendations Knowledge Base.
    """
    __tablename__ = "food_guidance"

    id = Column(Integer, primary_key=True, index=True)
    health_tag = Column(String, index=True, nullable=False)
    foods_to_favor = Column(Text, nullable=True)
    foods_to_limit = Column(Text, nullable=True)
    related_products = Column(Text, nullable=True)

    embedding = Column(EmbeddingVector(3072))


class Assessment(Base):
    __tablename__ = "assessments"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    dominant_dosha = Column(String, nullable=True)
    vata_percentage = Column(Float, nullable=True)
    pitta_percentage = Column(Float, nullable=True)
    kapha_percentage = Column(Float, nullable=True)
    bmi = Column(Float, nullable=True)

    disease_risk_score = Column(Float, nullable=True)
    nutrition_score = Column(Float, nullable=True)
    sleep_score = Column(Float, nullable=True)

    answers_json = Column(Text, nullable=True)
    ai_summary = Column(Text, nullable=True)
    ai_recommendations = Column(Text, nullable=True)

    patient = relationship("PatientProfile", back_populates="assessments")


class ChatSession(Base):
    __tablename__ = "chat_sessions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id"), nullable=True)
    title = Column(String, default="New Clinical Consultation")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    user = relationship("User", back_populates="chat_sessions", foreign_keys=[user_id])
    messages = relationship("ChatMessage", back_populates="session", order_by="ChatMessage.created_at.asc()", cascade="all, delete-orphan")


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("chat_sessions.id"), nullable=False)
    sender = Column(String, nullable=False)  # "user" | "ai"
    content = Column(Text, nullable=False)
    sources_json = Column(Text, nullable=True)
    safety_alerts_json = Column(Text, nullable=True)
    model_used = Column(String, nullable=True)
    latency_ms = Column(Float, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    session = relationship("ChatSession", back_populates="messages")


class LabReport(Base):
    __tablename__ = "lab_reports"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id"), nullable=False)
    uploaded_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    filename = Column(String, nullable=False)
    report_category = Column(String, default="GENERAL_LAB")  # GENERAL_LAB | ONCOLOGY_SCREENING
    triage_level = Column(String, default="ROUTINE_WELLNESS")  # URGENT_DOCTOR_REQUIRED | DOCTOR_FOLLOWUP_RECOMMENDED | ROUTINE_WELLNESS
    treat_at_home_safe = Column(Boolean, default=True)
    doctor_visit_required = Column(Boolean, default=False)
    doctor_recommendation = Column(Text, nullable=True)
    biomarkers_json = Column(Text, nullable=True)
    risk_flags_json = Column(Text, nullable=True)
    recommended_tags_json = Column(Text, nullable=True)
    home_remedies_json = Column(Text, nullable=True)
    company_supplements_json = Column(Text, nullable=True)
    pharmacy_options_json = Column(Text, nullable=True)
    recommended_exercises_json = Column(Text, nullable=True)
    daily_regimen_json = Column(Text, nullable=True)
    ai_interpretation = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    patient = relationship("PatientProfile", back_populates="lab_reports")


class CarePlan(Base):
    __tablename__ = "care_plans"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id"), nullable=False)
    created_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    approved_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    status = Column(String, default="DRAFT")  # DRAFT | APPROVED
    title = Column(String, nullable=False)
    goal_tags_json = Column(Text, nullable=True)
    regimen_json = Column(Text, nullable=True)
    pharmacy_regimen_json = Column(Text, nullable=True)
    dietary_plan_json = Column(Text, nullable=True)
    recommended_exercises_json = Column(Text, nullable=True)
    lifestyle_notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    approved_at = Column(DateTime(timezone=True), nullable=True)

    patient = relationship("PatientProfile", back_populates="care_plans")


class ClinicalNote(Base):
    __tablename__ = "clinical_notes"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patient_profiles.id"), nullable=False)
    author_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    subjective = Column(Text, nullable=False)
    objective = Column(Text, nullable=True)
    assessment = Column(Text, nullable=True)
    plan = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    patient = relationship("PatientProfile", back_populates="clinical_notes")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, nullable=True)
    user_email = Column(String, nullable=True)
    action = Column(String, nullable=False, index=True)
    resource_type = Column(String, nullable=False)
    resource_id = Column(String, nullable=True)
    details_json = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
