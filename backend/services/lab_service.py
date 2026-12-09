import json
import re
from typing import Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from core.ai import get_embedding
from models import FoodGuidance, PatientProfile
from schemas import BiomarkerItem, SupplementSuggestion
from services.llm_router import analyze_image_with_vision, generate_chat_completion
from services.safety_service import evaluate_product_safety
from services.vector_service import search_food_guidance, search_products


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
) -> Tuple[List[BiomarkerItem], List[str], List[str], str, bool, str, str]:
    """
    Evaluates numeric & qualitative findings against clinical/oncology screening thresholds.
    Returns (evaluated_items, risk_flags, tags, report_category, doctor_required, triage_level, doctor_reason).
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

        # Qualitative / pathology / imaging red flags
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
        doctor_required = True
        doctor_reason = (
            "DOCTOR / ONCOLOGIST CONSULTATION REQUIRED: Abnormal tumor-marker, hematology, or suspicious pathology/imaging "
            "findings were detected. Home remedies and supplements CANNOT diagnose, treat, or cure cancer—book an urgent "
            "clinical evaluation (e.g., confirmatory imaging or specialist consult)."
        )
    elif general_abnormal:
        report_category = "GENERAL_LAB"
        triage_level = "DOCTOR_FOLLOWUP_RECOMMENDED"
        doctor_required = True
        doctor_reason = (
            "PHYSICIAN FOLLOW-UP RECOMMENDED: One or more biomarkers are outside standard reference ranges. Review these "
            "results with your doctor before starting targeted supplements."
        )
    else:
        report_category = "GENERAL_LAB"
        triage_level = "ROUTINE_WELLNESS"
        doctor_required = False
        doctor_reason = (
            "NO URGENT RED FLAGS DETECTED: Evaluated markers fall within standard reference ranges. Continue routine "
            "preventive checkups and balanced nutrition."
        )

    if not tags_set:
        tags_set.add("immunity")

    return (
        evaluated,
        risk_flags,
        sorted(tags_set),
        report_category,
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
) -> Tuple[List[str], List[SupplementSuggestion], List[SupplementSuggestion]]:
    """
    Dynamically queries the DB knowledge base (FoodGuidance + Product) to assemble:
    - Safe supportive home remedies / dietary practices
    - Safety-screened Company Catalog supplements
    - General pharmacy / OTC options to discuss with a physician
    """
    query_text = " ".join(
        recommended_tags + [b.name for b in biomarkers if b.status != "NORMAL"] + risk_flags
    ) or "general immunity wellness"
    q_vec = get_embedding(query_text, allow_offline_fallback=True)

    # 1. Dynamic home remedies / dietary guidance from FoodGuidance DB table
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
    product_hits = search_products(db, q_vec, limit=3)
    company_supplements: List[SupplementSuggestion] = []
    for prod, score in product_hits:
        alert = evaluate_product_safety(prod, profile, oncology_context=oncology_ctx)
        if alert.severity == "CONTRAINDICATED" and triage_level == "URGENT_DOCTOR_REQUIRED":
            # Still surface explicitly why it is contraindicated or skip unsafe recommendations
            pass
        company_supplements.append(
            SupplementSuggestion(
                name=prod.name,
                source="COMPANY_CATALOG",
                rationale=f"Matched {prod.category or 'formulation'} (similarity {round(score * 100)}%)",
                dosage_or_note=prod.usage or prod.dosage or "As directed by healthcare practitioner",
                safety_status=alert.severity,
                safety_note=alert.reason,
            )
        )

    # 3. General Pharmacy / OTC Support mapped to actual abnormal markers
    pharmacy_options: List[SupplementSuggestion] = []
    marker_names_abnormal = " ".join(b.name.lower() for b in biomarkers if b.status != "NORMAL")
    if "vitamin d" in marker_names_abnormal:
        pharmacy_options.append(
            SupplementSuggestion(
                name="Cholecalciferol (Vitamin D3) Pharmacy Formulation",
                source="PHARMACY_OTC",
                rationale="Low Vitamin D3 detected on lab panel.",
                dosage_or_note="Ask physician for weekly vs daily IU dosing based on serum 25(OH)D.",
                safety_status="CAUTION",
                safety_note="Avoid mega-dosing without physician supervision.",
            )
        )
    if "vitamin b12" in marker_names_abnormal:
        pharmacy_options.append(
            SupplementSuggestion(
                name="Methylcobalamin (Vitamin B12) Sublingual / Oral",
                source="PHARMACY_OTC",
                rationale="Low Vitamin B12 detected on lab panel.",
                dosage_or_note="Confirm dosage with physician; check intrinsic factor if persistent.",
                safety_status="SAFE",
                safety_note="Water-soluble B-vitamin; confirm with clinician.",
            )
        )
    if "hemoglobin" in marker_names_abnormal:
        pharmacy_options.append(
            SupplementSuggestion(
                name="Gentle Ferrous Bisglycinate + Vitamin C (Pharmacy Iron)",
                source="PHARMACY_OTC",
                rationale="Low Hemoglobin detected — evaluate for iron-deficiency anemia.",
                dosage_or_note="Do NOT start iron before physician determines anemia cause.",
                safety_status="CAUTION",
                safety_note="Requires physician workup to rule out GI/hematologic causes.",
            )
        )
    if "hba1c" in marker_names_abnormal or "glucose" in marker_names_abnormal:
        pharmacy_options.append(
            SupplementSuggestion(
                name="Soluble Dietary Fiber (Psyllium Husk) + Glycemic Counseling",
                source="PHARMACY_OTC",
                rationale="Elevated glycemic marker (HbA1c / Glucose).",
                dosage_or_note="Separate from oral medications by 2 hours; verify with doctor.",
                safety_status="CAUTION",
                safety_note="Monitor blood sugar if taking antidiabetic medications.",
            )
        )
    if not pharmacy_options and triage_level != "ROUTINE_WELLNESS":
        pharmacy_options.append(
            SupplementSuggestion(
                name="Clinician-Guided Targeted Micronutrient / Electrolyte Support",
                source="PHARMACY_OTC",
                rationale="Supportive pharmacy options depend on confirmatory physician diagnosis.",
                dosage_or_note="Bring full report to your doctor before purchasing OTC supplements.",
                safety_status="CAUTION",
                safety_note="Required physician verification for abnormal screening findings.",
            )
        )

    return home_remedies[:8], company_supplements, pharmacy_options


def extract_biomarkers_from_file(file_bytes: bytes, mime_type: str) -> Tuple[List[BiomarkerItem], str, Optional[str]]:
    """
    Uses Gemini multimodal Vision OCR to extract numeric biomarkers, qualitative
    pathology/oncology/radiology findings, and an ethical non-diagnostic summary
    in a single low-latency Vision call.
    Returns (biomarkers, raw_notes, vision_interpretation).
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
        "explain what the flagged markers mean, state clearly whether a doctor/oncologist visit is required, "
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
