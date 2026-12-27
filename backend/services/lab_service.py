import json
import re
from typing import Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from core.ai import get_embedding
from models import PatientProfile, PharmacyProduct, Product
from schemas import BiomarkerItem, DailyRegimenStep, ExerciseRecommendation, SupplementSuggestion
from services.exercise_service import build_exercises_and_regimen
from services.llm_router import analyze_image_with_vision, generate_chat_completion
from services.safety_service import evaluate_product_safety
from services.vector_service import rank_by_goals_and_similarity, search_food_guidance


BIOMARKER_TAG_RULES: Dict[str, Dict[str, object]] = {
    # General metabolic & micronutrient markers
    "vitamin d": {"low": 30.0, "high": 100.0, "unit": "ng/mL", "tags": ["bone_health", "hormonal_balance", "immunity"], "oncology": False},
    "vitamin b12": {"low": 200.0, "high": 900.0, "unit": "pg/mL", "tags": ["energy", "gut_health"], "oncology": False},
    "hba1c": {"low": 4.0, "high": 5.6, "unit": "%", "tags": ["weight_management", "hormonal_balance"], "oncology": False},
    "fasting glucose": {"low": 70.0, "high": 99.0, "unit": "mg/dL", "tags": ["weight_management", "energy"], "oncology": False},
    "tsh": {"low": 0.4, "high": 4.0, "unit": "mIU/L", "tags": ["hormonal_balance", "energy"], "oncology": False},
    "hemoglobin": {"low": 12.0, "high": 17.5, "unit": "g/dL", "tags": ["energy", "immunity"], "oncology": False},
    "ldl": {"low": 0.0, "high": 100.0, "unit": "mg/dL", "tags": ["weight_management", "gut_health"], "oncology": False},
    "crp": {"low": 0.0, "high": 3.0, "unit": "mg/L", "tags": ["immunity", "gut_health"], "oncology": False},
    # Hematology & early-stage oncology screening markers
    "wbc": {"low": 4.0, "high": 11.0, "unit": "10^9/L", "tags": ["immunity"], "oncology": True},
    "platelets": {"low": 150.0, "high": 450.0, "unit": "10^9/L", "tags": ["immunity"], "oncology": True},
    "psa": {"low": 0.0, "high": 4.0, "unit": "ng/mL", "tags": ["immunity", "hormonal_balance"], "oncology": True},
    "ca-125": {"low": 0.0, "high": 35.0, "unit": "U/mL", "tags": ["immunity", "hormonal_balance"], "oncology": True},
    "ca 125": {"low": 0.0, "high": 35.0, "unit": "U/mL", "tags": ["immunity", "hormonal_balance"], "oncology": True},
    "cea": {"low": 0.0, "high": 3.0, "unit": "ng/mL", "tags": ["immunity", "gut_health"], "oncology": True},
    "afp": {"low": 0.0, "high": 10.0, "unit": "ng/mL", "tags": ["immunity", "gut_health"], "oncology": True},
    "ca 19-9": {"low": 0.0, "high": 37.0, "unit": "U/mL", "tags": ["immunity", "gut_health"], "oncology": True},
    "ldh": {"low": 140.0, "high": 280.0, "unit": "U/L", "tags": ["immunity", "energy"], "oncology": True},
}

ONCOLOGY_TEXT_KEYWORDS = (
    "bi-rads 3",
    "bi-rads 4",
    "bi-rads 5",
    "carcinoma",
    "malignan",
    "suspicious",
    "lesion",
    "atypical",
    "dysplasia",
    "neoplasm",
    "nodule",
    "biopsy",
    "mass",
    "high-grade",
    "adenocarcinoma",
    "hpv positive",
)


def evaluate_biomarkers(
    biomarkers: List[BiomarkerItem],
    notes: Optional[str] = None,
) -> Tuple[List[BiomarkerItem], List[str], List[str], str, bool, bool, str, str]:
    """
    Evaluates numeric & qualitative findings against clinical/oncology screening thresholds.
    Returns (evaluated_items, risk_flags, tags, report_category, treat_at_home_safe, doctor_required, triage_level, doctor_reason).
    """
    evaluated: List[BiomarkerItem] = []
    risk_flags: List[str] = []
    tags_set = set()
    oncology_hit = False
    general_abnormal = False

    for bm in biomarkers:
        name_l = bm.name.lower()
        val_l = str(bm.value).lower()
        status = (bm.status or "NORMAL").upper()
        ref_range = bm.reference_range

        num_match = re.search(r"[-+]?\d*\.?\d+", str(bm.value))
        num_val = float(num_match.group()) if num_match else None

        matched_numeric = False
        for key, rule in BIOMARKER_TAG_RULES.items():
            if key in name_l and num_val is not None:
                matched_numeric = True
                low = float(rule["low"])
                high = float(rule["high"])
                ref_range = ref_range or f"{low}-{high} {rule['unit']}"
                if num_val < low:
                    status = "CRITICAL" if rule["oncology"] and num_val < low * 0.6 else "LOW"
                    risk_flags.append(f"Low {bm.name}: {bm.value} {bm.unit or ''} (ref {ref_range})")
                    tags_set.update(rule["tags"])  # type: ignore[arg-type]
                    general_abnormal = True
                    if rule["oncology"]:
                        oncology_hit = True
                elif num_val > high:
                    status = "CRITICAL" if rule["oncology"] else "HIGH"
                    risk_flags.append(f"Elevated {bm.name}: {bm.value} {bm.unit or ''} (ref {ref_range})")
                    tags_set.update(rule["tags"])  # type: ignore[arg-type]
                    general_abnormal = True
                    if rule["oncology"]:
                        oncology_hit = True
                else:
                    status = "NORMAL"
                break

        combined_text = f"{name_l} {val_l}"
        if any(kw in combined_text for kw in ONCOLOGY_TEXT_KEYWORDS):
            oncology_hit = True
            general_abnormal = True
            if not matched_numeric:
                status = "CRITICAL"
            risk_flags.append(f"Screening/Pathology finding requires physician review: {bm.name} — {bm.value}")
            tags_set.add("immunity")

        if status in ("LOW", "HIGH", "CRITICAL") and not matched_numeric and not any(
            bm.name in rf for rf in risk_flags
        ):
            general_abnormal = True
            risk_flags.append(f"Abnormal {bm.name}: {bm.value} ({status})")

        evaluated.append(
            BiomarkerItem(
                name=bm.name,
                value=bm.value,
                unit=bm.unit,
                reference_range=ref_range,
                status=status,
            )
        )

    if notes and any(kw in notes.lower() for kw in ONCOLOGY_TEXT_KEYWORDS):
        oncology_hit = True
        general_abnormal = True
        risk_flags.append(f"Clinical report note flagged for specialist review: {notes[:160]}")

    if oncology_hit:
        report_category = "ONCOLOGY_SCREENING"
        triage_level = "URGENT_DOCTOR_REQUIRED"
        treat_at_home_safe = False
        doctor_required = True
        doctor_reason = (
            "CANNOT BE TREATED AT HOME — URGENT ONCOLOGIST / PHYSICIAN CONSULTATION REQUIRED: Abnormal tumor-marker, "
            "hematology, or suspicious pathology/imaging findings were detected. Home remedies, exercises, and supplements "
            "cannot diagnose or treat cancer—book confirmatory specialist evaluation promptly."
        )
    elif general_abnormal:
        report_category = "GENERAL_LAB"
        triage_level = "DOCTOR_FOLLOWUP_RECOMMENDED"
        treat_at_home_safe = False
        doctor_required = True
        doctor_reason = (
            "DOCTOR CONSULTATION RECOMMENDED BEFORE SELF-TREATMENT: One or more markers are outside standard reference "
            "ranges. Mild nutritional support can begin alongside lifestyle care, but review this panel with a physician."
        )
    else:
        report_category = "GENERAL_LAB"
        triage_level = "ROUTINE_WELLNESS"
        treat_at_home_safe = True
        doctor_required = False
        doctor_reason = (
            "SAFE FOR ROUTINE HOME WELLNESS CARE: Evaluated markers fall within standard reference ranges. Continue "
            "preventive checkups, balanced diet, and daily movement."
        )

    if not tags_set:
        tags_set.add("immunity")

    return (
        evaluated,
        risk_flags,
        sorted(tags_set),
        report_category,
        treat_at_home_safe,
        doctor_required,
        triage_level,
        doctor_reason,
    )


def build_supportive_recommendations(
    db: Session,
    biomarkers: List[BiomarkerItem],
    risk_flags: List[str],
    recommended_tags: List[str],
    triage_level: str,
    profile: Optional[PatientProfile],
) -> Tuple[
    List[str],
    List[SupplementSuggestion],
    List[SupplementSuggestion],
    List[ExerciseRecommendation],
    List[DailyRegimenStep],
]:
    """
    Dynamically queries ALL THREE DB knowledge bases (FoodGuidance, Product, PharmacyProduct)
    and constructs exercises + daily regimen.
    """
    abnormal_terms = [f"{b.name} {b.status}" for b in biomarkers if b.status != "NORMAL"]
    query_text = " ".join(recommended_tags + abnormal_terms + risk_flags) or "general immunity wellness"
    q_vec = get_embedding(query_text, allow_offline_fallback=True)

    # 1. Dynamic home remedies / dietary guidance from FoodGuidance DB
    food_hits = search_food_guidance(db, q_vec, limit=2)
    home_remedies: List[str] = []
    for fg, _ in food_hits:
        if fg.foods_to_favor:
            for item in fg.foods_to_favor.split(";"):
                clean = item.strip()
                if clean and clean not in home_remedies:
                    home_remedies.append(clean)
    if triage_level == "URGENT_DOCTOR_REQUIRED":
        home_remedies.insert(
            0,
            "Supportive nutrition only (not cancer treatment): prioritize warm, cooked, antioxidant-rich whole foods, "
            "culinary turmeric/ginger, adequate protein, and hydration while awaiting oncologist evaluation.",
        )

    # 2. Dynamic Company Catalog Supplements (screened against safety & oncology context)
    oncology_ctx = " ".join(risk_flags) if triage_level == "URGENT_DOCTOR_REQUIRED" else None
    all_products = db.query(Product).all()
    product_hits = rank_by_goals_and_similarity(
        all_products,
        recommended_tags,
        q_vec,
        limit=4,
        text_fields_fn=lambda p: f"{p.health_tags or ''} {p.category or ''} {p.benefits or ''} {p.why_to_use or ''}",
    )
    company_supplements: List[SupplementSuggestion] = []
    for prod, score in product_hits:
        alert = evaluate_product_safety(prod, profile, oncology_context=oncology_ctx, db=db)
        company_supplements.append(
            SupplementSuggestion(
                name=prod.name,
                source="COMPANY_CATALOG",
                prescription_required=False,
                active_ingredients=prod.ingredients,
                why_to_use=prod.why_to_use or prod.benefits,
                rationale=f"Company Catalog match ({prod.category or 'formulation'}, score {score})",
                dosage_or_note=prod.usage or prod.dosage or "As directed by healthcare practitioner",
                safety_status=alert.severity,
                safety_note=alert.reason,
            )
        )

    # 3. Dynamic Pharmacy Medicines & OTC Supplements from PharmacyProduct DB
    all_pharmacy = db.query(PharmacyProduct).all()
    pharm_hits = rank_by_goals_and_similarity(
        all_pharmacy,
        recommended_tags,
        q_vec,
        limit=4,
        text_fields_fn=lambda pp: f"{pp.health_tags or ''} {pp.category or ''} {pp.drug_class or ''} {pp.why_to_use or ''}",
    )
    pharmacy_options: List[SupplementSuggestion] = []
    for pp, score in pharm_hits:
        src_type = "PHARMACY_RX" if pp.prescription_required else "PHARMACY_OTC"
        safety_status = "CAUTION" if pp.prescription_required or triage_level == "URGENT_DOCTOR_REQUIRED" else "SAFE"
        safety_note = (
            f"Prescription / Doctor oversight required. {pp.warnings or ''}"
            if pp.prescription_required
            else (pp.warnings or "Verify dosing with pharmacist or physician.")
        )
        src_label = f" • {pp.source_database}" if pp.source_database else ""
        pharmacy_options.append(
            SupplementSuggestion(
                name=pp.name,
                source=src_type,
                prescription_required=bool(pp.prescription_required),
                active_ingredients=pp.active_ingredients,
                why_to_use=pp.why_to_use or pp.description,
                rationale=f"{pp.drug_class or 'Pharmacy Option'} (score {score}{src_label})",
                dosage_or_note=pp.typical_regimen or "Verify dosing with pharmacist or physician",
                safety_status=safety_status,
                safety_note=safety_note.strip(),
            )
        )

    exercises, regimen = build_exercises_and_regimen(
        tags=recommended_tags,
        triage_level=triage_level,
        profile=profile,
        company_names=[c.name for c in company_supplements if c.safety_status != "CONTRAINDICATED"],
        pharmacy_names=[p.name for p in pharmacy_options],
    )

    return home_remedies[:8], company_supplements, pharmacy_options, exercises, regimen


def extract_biomarkers_from_file(file_bytes: bytes, mime_type: str) -> Tuple[List[BiomarkerItem], str, Optional[str]]:
    """
    Uses Gemini multimodal Vision OCR to extract numeric biomarkers, qualitative
    pathology/oncology/radiology findings, and an ethical non-diagnostic summary
    in a single low-latency Vision call.
    """
    prompt = (
        "You are a clinical OCR parser. Inspect this medical lab, blood panel, pathology, or oncology screening report.\n"
        "Extract EVERY biomarker or screening finding (numeric values like HbA1c, Vitamin D3, PSA, CA-125, CEA, WBC, "
        "Platelets, Hemoglobin AND qualitative findings like BI-RADS, biopsy impression, cytology, nodules).\n"
        "Return ONLY a valid JSON object with keys:\n"
        '  "summary_notes": "short factual summary of non-numeric text or impression",\n'
        '  "clinical_interpretation": "3-4 concise non-diagnostic bullets explaining findings and whether physician evaluation is needed (include disclaimer)",\n'
        '  "biomarkers": [{"name": "...", "value": "...", "unit": "...", "reference_range": "...", "status": "LOW|NORMAL|HIGH|CRITICAL"}]\n'
        "Do not invent any values not visible in the document."
    )
    raw_text, _ = analyze_image_with_vision(file_bytes, mime_type, prompt)

    json_match = re.search(r"\{.*\}", raw_text, re.DOTALL)
    if json_match:
        parsed_obj = json.loads(json_match.group())
        notes = str(parsed_obj.get("summary_notes", ""))
        interp = parsed_obj.get("clinical_interpretation")
        interp_str = str(interp).strip() if interp else None
        items = [
            BiomarkerItem(**item)
            for item in parsed_obj.get("biomarkers", [])
            if isinstance(item, dict) and "name" in item
        ]
        if items:
            return items, notes, interp_str

    arr_match = re.search(r"\[.*\]", raw_text, re.DOTALL)
    if arr_match:
        parsed_arr = json.loads(arr_match.group())
        items = [BiomarkerItem(**item) for item in parsed_arr if isinstance(item, dict) and "name" in item]
        if items:
            return items, "", None

    raise ValueError("Could not parse structured biomarkers or findings from the uploaded report image/PDF.")


def generate_lab_interpretation(
    biomarkers: List[BiomarkerItem],
    risk_flags: List[str],
    recommended_tags: List[str],
    triage_level: str,
    doctor_recommendation: str,
    profile: Optional[PatientProfile],
) -> str:
    summary_lines = [f"- {b.name}: {b.value} {b.unit or ''} [{b.status}]" for b in biomarkers]
    dosha_note = (
        f"Assessed Dosha: {profile.dosha}."
        if profile and profile.dosha and profile.vata_percentage is not None
        else "Dosha: Not yet assessed."
    )
    prompt = (
        f"Patient Context: {dosha_note}\n"
        f"Triage Level: {triage_level}\n"
        f"Biomarkers / Findings:\n" + "\n".join(summary_lines) + "\n"
        f"Flagged Abnormalities: {', '.join(risk_flags) if risk_flags else 'None'}\n"
        f"Doctor Escalation Guidance: {doctor_recommendation}\n\n"
        "Provide a clear, ethical, non-diagnostic clinical summary (3-5 concise bullets): "
        "explain what the flagged markers mean, state clearly whether it can be managed at home or requires a doctor visit, "
        "and distinguish supportive nutrition from medical treatment."
    )
    system_prompt = (
        "You are McZEN AI Clinical Lab & Screening Interpreter. Never diagnose cancer or claim herbs/supplements cure disease. "
        "Be factual, transparent, and prioritize patient safety."
    )
    try:
        answer, _, _ = generate_chat_completion(system_prompt, prompt, temperature=0.2)
        return answer
    except Exception:
        if risk_flags:
            return (
                f"{doctor_recommendation}\n\n"
                "Flagged Findings:\n"
                + "\n".join(f"• {flag}" for flag in risk_flags)
                + f"\n• Focus areas: {', '.join(recommended_tags)}."
            )
        return (
            "All parsed biomarkers appear within standard reference ranges. "
            "Maintain balanced whole-food nutrition, hydration, and routine preventive checkups."
        )
