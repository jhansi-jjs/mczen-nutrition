export interface SafetyAlert {
  product_name: string;
  severity: "SAFE" | "CAUTION" | "CONTRAINDICATED";
  reason: string;
}

export interface RAGProductSource {
  id: number;
  name: string;
  source_type?: "product" | "food_guidance";
  category?: string;
  relevance_score: number;
}

export interface ChatMessage {
  id: string | number;
  sender: "user" | "ai";
  content: string;
  sources?: RAGProductSource[];
  safety_alerts?: SafetyAlert[];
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
  health_score?: number | null;
  stress_level?: string | null;
}

export interface UserProfile {
  id: number;
  email: string;
  role: "ADMIN" | "DOCTOR" | "NUTRITIONIST" | "PATIENT" | "RECEPTIONIST";
  is_active: boolean;
  patient_profile?: PatientProfile | null;
}

export interface Product {
  id: number;
  name: string;
  brand_line?: string;
  category?: string;
  form?: string;
  pack_size?: string;
  ingredients?: string;
  benefits?: string;
  dosage?: string;
  usage?: string;
  warnings?: string;
  health_tags?: string;
  side_effects?: string;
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

export interface SupplementSuggestion {
  name: string;
  source: "COMPANY_CATALOG" | "PHARMACY_OTC";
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
  doctor_visit_required: boolean;
  doctor_recommendation?: string;
  biomarkers: BiomarkerItem[];
  risk_flags: string[];
  recommended_tags: string[];
  home_remedies: string[];
  company_supplements: SupplementSuggestion[];
  pharmacy_options: SupplementSuggestion[];
  ai_interpretation?: string;
  created_at?: string;
}

export interface RegimenItem {
  time_of_day: string;
  product_name: string;
  category?: string;
  dosage: string;
  safety_status: string;
  safety_note?: string;
}

export interface CarePlan {
  id: number;
  patient_id: number;
  status: "DRAFT" | "APPROVED";
  title: string;
  goal_tags: string[];
  regimen: RegimenItem[];
  dietary_plan: {
    foods_to_favor?: string[];
    foods_to_limit?: string[];
  };
  lifestyle_notes?: string;
  created_at?: string;
  approved_at?: string;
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

export interface SystemStatus {
  active_model: string;
  fallback_models: string[];
  db_backend: string;
  status: string;
  version: string;
}
