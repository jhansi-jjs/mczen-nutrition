export interface SafetyAlert {
  product_name: string;
  severity: "SAFE" | "CAUTION" | "CONTRAINDICATED";
  reason: string;
  rule_code?: string | null;
  alternative_suggestion?: string | null;
}

export interface SafetyRule {
  id: number;
  rule_code: string;
  rule_category: string;
  trigger_keyword: string;
  substance_pattern: string;
  min_age?: number | null;
  max_age?: number | null;
  severity: "SAFE" | "CAUTION" | "CONTRAINDICATED";
  clinical_rationale: string;
  alternative_suggestion?: string | null;
}

export interface SafetyGateResponse {
  overall_status: "SAFE" | "CAUTION" | "CONTRAINDICATED";
  blocked: boolean;
  alerts: SafetyAlert[];
}

export interface RAGProductSource {
  id: number;
  name: string;
  source_type?: "product" | "pharmacy" | "food_guidance" | "food_item" | "skin_hair_supplement";
  category?: string;
  relevance_score: number;
}

export interface ChatMessage {
  id: string | number;
  sender: "user" | "ai";
  content: string;
  sources?: RAGProductSource[];
  safety_alerts?: SafetyAlert[];
  blocked_by_safety_gate?: boolean;
  model_used?: string;
  latency_ms?: number;
  created_at?: string;
}

export interface ChatSession {
  id: number;
  user_id: number;
  patient_id?: number | null;
  title: string;
  created_at?: string;
  updated_at?: string;
  messages: ChatMessage[];
}

export interface PatientProfile {
  id: number;
  user_id?: number;
  full_name?: string;
  age?: number | null;
  gender?: string | null;
  height?: number | null;
  weight?: number | null;
  bmi?: number | null;
  blood_group?: string | null;
  occupation?: string | null;
  dosha?: string | null;
  vata_percentage?: number | null;
  pitta_percentage?: number | null;
  kapha_percentage?: number | null;
  allergies?: string | null;
  current_medications?: string | null;
  chronic_conditions?: string | null;
  is_pregnant_or_nursing?: boolean;
  caffeine_sensitive?: boolean;
  skin_type?: string | null;
  skin_concerns?: string | null;
  hair_scalp_concerns?: string | null;
  current_supplements?: string | null;
  health_score?: number | null;
  stress_level?: string | null;
}

export interface SkinHairSupplementItem {
  id: number;
  brand: string;
  product_name: string;
  category: "skin" | "hair" | "supplement";
  sub_category?: string | null;
  is_pharmacy_grade: boolean;
  form_factor?: string | null;
  key_active_ingredients: string[];
  suitable_for?: string | null;
  safety_notes?: string | null;
  usage_timing?: string | null;
  safety_status?: "SAFE" | "CAUTION" | "CONTRAINDICATED" | null;
  safety_reason?: string | null;
}

export interface SkinHairRoutineItem {
  slot: string;
  brand: string;
  product_name: string;
  form_factor?: string | null;
  key_active_ingredients: string[];
  usage_timing?: string | null;
  safety_status: string;
  safety_note?: string | null;
}

export interface UserProfile {
  id: number;
  email: string;
  role: "DOCTOR" | "SPECIALIST" | "PATIENT" | "NUTRITIONIST";
  is_active: boolean;
  patient_profile?: PatientProfile | null;
}

export interface Product {
  id: number;
  name: string;
  brand_line?: string;
  manufacturer?: string;
  category?: string;
  form?: string;
  pack_size?: string;
  description?: string;
  ingredients?: string;
  benefits?: string;
  why_to_use?: string;
  dosage?: string;
  usage?: string;
  warnings?: string;
  health_tags?: string;
  side_effects?: string;
}

export interface PharmacyProduct {
  id: number;
  name: string;
  generic_name?: string;
  drug_class?: string;
  category?: string;
  dosage_form?: string;
  ayurvedic_classification?: string;
  dosha_effect?: string;
  target_biomarkers?: string;
  prescription_required: boolean;
  source_database?: string;
  description?: string;
  active_ingredients?: string;
  why_to_use?: string;
  typical_regimen?: string;
  warnings?: string;
  health_tags?: string;
}

export interface FoodItem {
  id: number;
  name: string;
  food_group: string;
  region_origin?: string;
  serving_size?: string;
  calories_kcal?: number;
  protein_g?: number;
  carbs_g?: number;
  fat_g?: number;
  fiber_g?: number;
  iron_mg?: number;
  vitamin_d_mcg?: number;
  vitamin_b12_mcg?: number;
  calcium_mg?: number;
  glycemic_index?: number;
  glycemic_load?: string;
  vata_effect?: string;
  pitta_effect?: string;
  kapha_effect?: string;
  prakriti_suitability?: string;
  target_biomarkers?: string;
  clinical_notes?: string;
}

export interface FoodGuidanceItem {
  id: number;
  health_tag: string;
  foods_to_favor?: string;
  foods_to_limit?: string;
  related_products?: string;
}

export interface DoshaQuestion {
  id: string;
  domain: string;
  weight: number;
  question: string;
  options: Record<"Vata" | "Pitta" | "Kapha", string>;
}

export interface AssessmentRecord {
  id: number;
  patient_id: number;
  created_at?: string;
  dominant_dosha?: string;
  vata_percentage?: number;
  pitta_percentage?: number;
  kapha_percentage?: number;
  bmi?: number;
  disease_risk_score?: number;
  nutrition_score?: number;
  sleep_score?: number;
  ai_summary?: string;
  ai_recommendations?: string;
  dosha_diet_guidance?: {
    note: string;
    favor: string[];
    limit: string[];
  } | null;
}

export interface BiomarkerItem {
  name: string;
  value: string;
  unit?: string;
  reference_range?: string;
  status: "LOW" | "NORMAL" | "HIGH" | "CRITICAL";
}

export interface ExerciseRecommendation {
  name: string;
  duration: string;
  frequency: string;
  intensity: string;
  why_it_helps: string;
  precaution?: string;
}

export interface DailyRegimenStep {
  time_of_day: string;
  action: string;
  details: string;
}

export interface SupplementSuggestion {
  name: string;
  source: "COMPANY_CATALOG" | "PHARMACY_OTC" | "PHARMACY_RX";
  prescription_required: boolean;
  active_ingredients?: string;
  why_to_use?: string;
  rationale: string;
  dosage_or_note: string;
  safety_status: string;
  safety_note?: string;
}

export interface LabReport {
  id: number;
  patient_id: number;
  filename: string;
  report_category: "GENERAL_LAB" | "ONCOLOGY_SCREENING";
  triage_level: "URGENT_DOCTOR_REQUIRED" | "DOCTOR_FOLLOWUP_RECOMMENDED" | "ROUTINE_WELLNESS";
  treat_at_home_safe: boolean;
  doctor_visit_required: boolean;
  doctor_recommendation?: string;
  biomarkers: BiomarkerItem[];
  risk_flags: string[];
  recommended_tags: string[];
  home_remedies: string[];
  company_supplements: SupplementSuggestion[];
  pharmacy_options: SupplementSuggestion[];
  recommended_exercises: ExerciseRecommendation[];
  daily_regimen: DailyRegimenStep[];
  ai_interpretation?: string;
  created_at?: string;
}

export interface RegimenItem {
  time_of_day: string;
  product_name: string;
  source?: string;
  prescription_required?: boolean;
  category?: string;
  dosage: string;
  safety_status: string;
  safety_note?: string;
}

export interface CarePlanProgress {
  completed_days: number[];
  checked_tasks: Record<string, boolean>;
  reminders_enabled: boolean;
}

export interface CarePlan {
  id: number;
  patient_id: number;
  status: "DRAFT" | "SPECIALIST_REVIEWED" | "APPROVED" | "REJECTED";
  title: string;
  goal_tags: string[];
  regimen: RegimenItem[];
  pharmacy_regimen: RegimenItem[];
  dietary_plan: {
    foods_to_favor?: string[];
    foods_to_limit?: string[];
  };
  recommended_exercises: ExerciseRecommendation[];
  lifestyle_notes?: string;
  specialist_notes?: string;
  doctor_review_notes?: string;
  seasonal_regimen?: string;
  skin_hair_routine?: SkinHairRoutineItem[];
  progress?: CarePlanProgress;
  created_at?: string;
  approved_at?: string;
}

export interface CarePlanQueueItem {
  plan: CarePlan;
  patient: PatientProfile;
  safety_risks: SafetyAlert[];
  latest_lab_triage?: string | null;
}

export interface ClinicalNote {
  id: number;
  patient_id: number;
  author_user_id: number;
  subjective: string;
  objective?: string;
  assessment?: string;
  plan?: string;
  created_at?: string;
}

export interface AuditLogEntry {
  id: number;
  user_id?: number;
  user_email?: string;
  action: string;
  resource_type: string;
  resource_id?: string;
  details_json?: string;
  created_at?: string;
}

export interface SystemStatus {
  active_model: string;
  fallback_models: string[];
  db_backend: string;
  status: string;
  version: string;
}

export function getPortalPathForRole(role?: string): string {
  const r = (role || "").toUpperCase();
  if (r === "DOCTOR") return "/doctor";
  if (r === "SPECIALIST" || r === "NUTRITIONIST") return "/specialist";
  return "/patient";
}
