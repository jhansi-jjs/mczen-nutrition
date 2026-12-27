from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator
from models import UserRole


# -----------------
# USER & PROFILE SCHEMAS
# -----------------

class UserBase(BaseModel):
    email: EmailStr
    role: UserRole = UserRole.PATIENT


class UserCreate(UserBase):
    password: str = Field(..., min_length=6)
    full_name: Optional[str] = None

    @field_validator("role")
    @classmethod
    def validate_portal_role(cls, v: UserRole) -> UserRole:
        if v == UserRole.NUTRITIONIST:
            return UserRole.SPECIALIST
        if v not in {UserRole.PATIENT, UserRole.DOCTOR, UserRole.SPECIALIST}:
            raise ValueError("Role must be PATIENT, DOCTOR, or SPECIALIST.")
        return v


class PatientSafetyProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    age: Optional[int] = Field(default=None, ge=1, le=120)
    gender: Optional[str] = None
    height: Optional[float] = Field(default=None, gt=30, lt=260)
    weight: Optional[float] = Field(default=None, gt=5, lt=350)
    blood_group: Optional[str] = None
    occupation: Optional[str] = None
    allergies: Optional[str] = None
    current_medications: Optional[str] = None
    chronic_conditions: Optional[str] = None
    is_pregnant_or_nursing: Optional[bool] = None
    caffeine_sensitive: Optional[bool] = None
    skin_type: Optional[str] = None
    skin_concerns: Optional[str] = None
    hair_scalp_concerns: Optional[str] = None
    current_supplements: Optional[str] = None


class PatientProfileResponse(BaseModel):
    id: int
    user_id: Optional[int] = None
    full_name: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    height: Optional[float] = None
    weight: Optional[float] = None
    bmi: Optional[float] = None
    blood_group: Optional[str] = None
    occupation: Optional[str] = None
    dosha: Optional[str] = None
    vata_percentage: Optional[float] = None
    pitta_percentage: Optional[float] = None
    kapha_percentage: Optional[float] = None
    allergies: Optional[str] = None
    current_medications: Optional[str] = None
    chronic_conditions: Optional[str] = None
    is_pregnant_or_nursing: Optional[bool] = False
    caffeine_sensitive: Optional[bool] = False
    skin_type: Optional[str] = None
    skin_concerns: Optional[str] = None
    hair_scalp_concerns: Optional[str] = None
    current_supplements: Optional[str] = None
    health_score: Optional[int] = None
    stress_level: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class UserResponse(UserBase):
    id: int
    is_active: bool
    patient_profile: Optional[PatientProfileResponse] = None

    model_config = ConfigDict(from_attributes=True)


# -----------------
# TOKEN SCHEMAS
# -----------------

class Token(BaseModel):
    access_token: str
    token_type: str


class TokenData(BaseModel):
    email: Optional[str] = None


# -----------------
# SAFETY GUARDRAILS
# -----------------

class SafetyAlert(BaseModel):
    product_name: str
    severity: str  # SAFE | CAUTION | CONTRAINDICATED
    reason: str
    rule_code: Optional[str] = None
    alternative_suggestion: Optional[str] = None


class SafetyRuleResponse(BaseModel):
    id: int
    rule_code: str
    rule_category: str
    trigger_keyword: str
    substance_pattern: str
    min_age: Optional[int] = None
    max_age: Optional[int] = None
    severity: str
    clinical_rationale: str
    alternative_suggestion: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class SafetyCheckRequest(BaseModel):
    patient_id: Optional[int] = None
    query_or_substance: str = Field(..., min_length=2)


class SafetyGateResponse(BaseModel):
    overall_status: str  # SAFE | CAUTION | CONTRAINDICATED
    blocked: bool = False
    alerts: List[SafetyAlert] = []


# -----------------
# AI / RAG & CHAT SESSION SCHEMAS
# -----------------

class RAGQueryRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=2000)
    session_id: Optional[int] = None
    patient_id: Optional[int] = None


class RAGProductSource(BaseModel):
    id: int
    name: str
    source_type: str = "product"  # product | food_guidance
    category: Optional[str] = None
    relevance_score: float


class RAGQueryResponse(BaseModel):
    answer: str
    sources: List[RAGProductSource]
    safety_alerts: List[SafetyAlert] = []
    blocked_by_safety_gate: bool = False
    session_id: Optional[int] = None
    model_used: str = "gemini-3.6-flash"
    latency_ms: Optional[float] = None


class ChatMessageResponse(BaseModel):
    id: int
    session_id: int
    sender: str
    content: str
    sources: List[RAGProductSource] = []
    safety_alerts: List[SafetyAlert] = []
    blocked_by_safety_gate: bool = False
    model_used: Optional[str] = None
    latency_ms: Optional[float] = None
    created_at: Optional[datetime] = None


class ChatSessionCreate(BaseModel):
    title: Optional[str] = "New Clinical Consultation"
    patient_id: Optional[int] = None


class ChatSessionResponse(BaseModel):
    id: int
    user_id: int
    patient_id: Optional[int] = None
    title: str
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    messages: List[ChatMessageResponse] = []


# -----------------
# PRODUCT & FOOD GUIDANCE SCHEMAS (ZERO PRICING POLICY)
# -----------------

class ProductBase(BaseModel):
    name: str
    brand_line: Optional[str] = None
    manufacturer: Optional[str] = None
    category: Optional[str] = None
    form: Optional[str] = None
    pack_size: Optional[str] = None
    description: Optional[str] = None
    ingredients: Optional[str] = None
    benefits: Optional[str] = None
    why_to_use: Optional[str] = None
    dosage: Optional[str] = None
    usage: Optional[str] = None
    warnings: Optional[str] = None
    health_tags: Optional[str] = None
    side_effects: Optional[str] = None
    image_url: Optional[str] = None


class ProductCreate(ProductBase):
    pass


class ProductUpdate(BaseModel):
    name: Optional[str] = None
    brand_line: Optional[str] = None
    manufacturer: Optional[str] = None
    category: Optional[str] = None
    form: Optional[str] = None
    pack_size: Optional[str] = None
    description: Optional[str] = None
    ingredients: Optional[str] = None
    benefits: Optional[str] = None
    why_to_use: Optional[str] = None
    dosage: Optional[str] = None
    usage: Optional[str] = None
    warnings: Optional[str] = None
    health_tags: Optional[str] = None
    side_effects: Optional[str] = None


class ProductResponse(ProductBase):
    id: int

    model_config = ConfigDict(from_attributes=True)


class PharmacyProductBase(BaseModel):
    name: str
    generic_name: Optional[str] = None
    drug_class: Optional[str] = None
    category: Optional[str] = None
    dosage_form: Optional[str] = None
    ayurvedic_classification: Optional[str] = None
    dosha_effect: Optional[str] = None
    target_biomarkers: Optional[str] = None
    prescription_required: bool = False
    source_database: Optional[str] = None
    description: Optional[str] = None
    active_ingredients: Optional[str] = None
    why_to_use: Optional[str] = None
    typical_regimen: Optional[str] = None
    warnings: Optional[str] = None
    health_tags: Optional[str] = None


class PharmacyProductCreate(PharmacyProductBase):
    pass


class PharmacyProductResponse(PharmacyProductBase):
    id: int

    model_config = ConfigDict(from_attributes=True)


class FoodItemBase(BaseModel):
    name: str
    food_group: str
    region_origin: Optional[str] = None
    serving_size: Optional[str] = None
    calories_kcal: Optional[float] = None
    protein_g: Optional[float] = None
    carbs_g: Optional[float] = None
    fat_g: Optional[float] = None
    fiber_g: Optional[float] = None
    iron_mg: Optional[float] = None
    vitamin_d_mcg: Optional[float] = None
    vitamin_b12_mcg: Optional[float] = None
    calcium_mg: Optional[float] = None
    glycemic_index: Optional[int] = None
    glycemic_load: Optional[str] = None
    vata_effect: Optional[str] = None
    pitta_effect: Optional[str] = None
    kapha_effect: Optional[str] = None
    prakriti_suitability: Optional[str] = None
    target_biomarkers: Optional[str] = None
    clinical_notes: Optional[str] = None


class FoodItemCreate(FoodItemBase):
    pass


class FoodItemResponse(FoodItemBase):
    id: int

    model_config = ConfigDict(from_attributes=True)


class FoodGuidanceCreate(BaseModel):
    health_tag: str
    foods_to_favor: str
    foods_to_limit: str
    related_products: Optional[str] = None


class FoodGuidanceResponse(BaseModel):
    id: int
    health_tag: str
    foods_to_favor: Optional[str] = None
    foods_to_limit: Optional[str] = None
    related_products: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class SkinHairSupplementBase(BaseModel):
    brand: str
    product_name: str
    category: str  # skin | hair | supplement
    sub_category: Optional[str] = None
    is_pharmacy_grade: bool = False
    form_factor: Optional[str] = None
    key_active_ingredients: List[str] = []
    suitable_for: Optional[str] = None
    safety_notes: Optional[str] = None
    usage_timing: Optional[str] = None


class SkinHairSupplementCreate(SkinHairSupplementBase):
    pass


class SkinHairSupplementResponse(SkinHairSupplementBase):
    id: int
    safety_status: Optional[str] = None
    safety_reason: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class SkinHairSafetyCheckRequest(BaseModel):
    patient_id: Optional[int] = None
    product_ids: List[int] = []
    query_text: Optional[str] = None


class SkinHairRoutineItem(BaseModel):
    slot: str  # AM Skincare | PM Skincare | Hair & Scalp | Oral Supplement
    brand: str
    product_name: str
    form_factor: Optional[str] = None
    key_active_ingredients: List[str] = []
    usage_timing: Optional[str] = None
    safety_status: str = "SAFE"
    safety_note: Optional[str] = None


# -----------------
# DOSHA ASSESSMENT SCHEMAS
# -----------------

class DoshaQuestionAnswer(BaseModel):
    question_id: str
    selected_dosha: str  # Vata | Pitta | Kapha


class DoshaAssessmentRequest(BaseModel):
    patient_id: Optional[int] = None  # Clinicians can submit for a specific patient
    full_name: Optional[str] = None
    age: int = Field(..., ge=1, le=120)
    gender: str
    height_cm: float = Field(..., gt=30, lt=260)
    weight_kg: float = Field(..., gt=5, lt=350)
    sleep_hours: float = Field(default=7.0, ge=1.0, le=16.0)
    stress_rating: int = Field(default=5, ge=1, le=10)
    diet_quality_rating: int = Field(default=6, ge=1, le=10)
    allergies: Optional[str] = None
    current_medications: Optional[str] = None
    chronic_conditions: Optional[str] = None
    is_pregnant_or_nursing: bool = False
    caffeine_sensitive: bool = False
    answers: List[DoshaQuestionAnswer] = Field(..., min_length=3)


class AssessmentResponse(BaseModel):
    id: int
    patient_id: int
    created_at: Optional[datetime] = None
    dominant_dosha: Optional[str] = None
    vata_percentage: Optional[float] = None
    pitta_percentage: Optional[float] = None
    kapha_percentage: Optional[float] = None
    bmi: Optional[float] = None
    disease_risk_score: Optional[float] = None
    nutrition_score: Optional[float] = None
    sleep_score: Optional[float] = None
    ai_summary: Optional[str] = None
    ai_recommendations: Optional[str] = None
    dosha_diet_guidance: Optional[Dict[str, Any]] = None

    model_config = ConfigDict(from_attributes=True)


# -----------------
# LAB REPORT ANALYZER SCHEMAS
# -----------------

class BiomarkerItem(BaseModel):
    name: str
    value: str
    unit: Optional[str] = None
    reference_range: Optional[str] = None
    status: str = "NORMAL"  # LOW | NORMAL | HIGH | CRITICAL


class ManualLabAnalyzeRequest(BaseModel):
    patient_id: Optional[int] = None
    report_title: str = "Clinical Lab Panel"
    biomarkers: List[BiomarkerItem] = []
    notes: Optional[str] = None


class ExerciseRecommendation(BaseModel):
    name: str
    duration: str
    frequency: str
    intensity: str
    why_it_helps: str
    precaution: Optional[str] = None


class DailyRegimenStep(BaseModel):
    time_of_day: str
    action: str
    details: str


class SupplementSuggestion(BaseModel):
    name: str
    source: str  # COMPANY_CATALOG | PHARMACY_OTC | PHARMACY_RX
    prescription_required: bool = False
    active_ingredients: Optional[str] = None
    why_to_use: Optional[str] = None
    rationale: str
    dosage_or_note: str
    safety_status: str = "CAUTION"
    safety_note: Optional[str] = None


class LabReportResponse(BaseModel):
    id: int
    patient_id: int
    filename: str
    report_category: str = "GENERAL_LAB"
    triage_level: str = "ROUTINE_WELLNESS"
    treat_at_home_safe: bool = True
    doctor_visit_required: bool = False
    doctor_recommendation: Optional[str] = None
    biomarkers: List[BiomarkerItem] = []
    risk_flags: List[str] = []
    recommended_tags: List[str] = []
    home_remedies: List[str] = []
    company_supplements: List[SupplementSuggestion] = []
    pharmacy_options: List[SupplementSuggestion] = []
    recommended_exercises: List[ExerciseRecommendation] = []
    daily_regimen: List[DailyRegimenStep] = []
    ai_interpretation: Optional[str] = None
    created_at: Optional[datetime] = None


# -----------------
# CARE PLAN SCHEMAS
# -----------------

class CarePlanGenerateRequest(BaseModel):
    patient_id: Optional[int] = None
    health_goals: List[str] = Field(..., min_length=1)
    title: Optional[str] = None


class RegimenItem(BaseModel):
    time_of_day: str  # Morning | Afternoon | Evening | Bedtime
    product_name: str
    source: str = "COMPANY_CATALOG"
    prescription_required: bool = False
    category: Optional[str] = None
    dosage: str
    safety_status: str = "SAFE"
    safety_note: Optional[str] = None


class CarePlanResponse(BaseModel):
    id: int
    patient_id: int
    status: str
    title: str
    goal_tags: List[str] = []
    regimen: List[RegimenItem] = []
    pharmacy_regimen: List[RegimenItem] = []
    dietary_plan: Dict[str, List[str]] = {}
    recommended_exercises: List[ExerciseRecommendation] = []
    lifestyle_notes: Optional[str] = None
    specialist_notes: Optional[str] = None
    doctor_review_notes: Optional[str] = None
    seasonal_regimen: Optional[str] = None
    skin_hair_routine: List[SkinHairRoutineItem] = []
    progress: Dict[str, Any] = {}
    created_at: Optional[datetime] = None
    approved_at: Optional[datetime] = None


class CarePlanReviewRequest(BaseModel):
    decision: str = Field(..., pattern="^(APPROVED|REJECTED)$")
    doctor_review_notes: Optional[str] = None
    title: Optional[str] = None
    regimen: Optional[List[RegimenItem]] = None
    pharmacy_regimen: Optional[List[RegimenItem]] = None
    skin_hair_routine: Optional[List[SkinHairRoutineItem]] = None
    lifestyle_notes: Optional[str] = None


class CarePlanSpecialistCustomizeRequest(BaseModel):
    seasonal_regimen: Optional[str] = None
    specialist_notes: Optional[str] = None
    dietary_plan: Optional[Dict[str, List[str]]] = None
    regimen: Optional[List[RegimenItem]] = None
    skin_hair_routine: Optional[List[SkinHairRoutineItem]] = None


class CarePlanProgressUpdate(BaseModel):
    completed_days: List[int] = []
    checked_tasks: Dict[str, bool] = {}
    reminders_enabled: bool = True


# -----------------
# CLINICAL NOTES & AUDIT LOGS
# -----------------

class ClinicalNoteCreate(BaseModel):
    subjective: str = Field(..., min_length=2)
    objective: Optional[str] = None
    assessment: Optional[str] = None
    plan: Optional[str] = None


class ClinicalNoteResponse(BaseModel):
    id: int
    patient_id: int
    author_user_id: int
    subjective: str
    objective: Optional[str] = None
    assessment: Optional[str] = None
    plan: Optional[str] = None
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class AuditLogResponse(BaseModel):
    id: int
    user_id: Optional[int] = None
    user_email: Optional[str] = None
    action: str
    resource_type: str
    resource_id: Optional[str] = None
    details_json: Optional[str] = None
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class SystemStatusResponse(BaseModel):
    active_model: str
    fallback_models: List[str] = []
    db_backend: str = "unknown"
    status: str = "healthy"
    version: str = "2.0.0"
