import json
import re
from typing import Dict, List, Optional, Tuple
from models import PatientProfile
from schemas import BiomarkerItem
from services.llm_router import analyze_image_with_vision, generate_chat_completion


BIOMARKER_TAG_RULES: Dict[str, Dict[str, object]] = {
    "vitamin d": {"low": 30.0, "high": 100.0, "unit": "ng/mL", "tags": ["bone_health", "hormonal_balance", "immunity"]},
    "vitamin b12": {"low": 200.0, "high": 900.0, "unit": "pg/mL", "tags": ["energy", "gut_health"]},
    "hba1c": {"low": 4.0, "high": 5.6, "unit": "%", "tags": ["weight_management", "hormonal_balance"]},
    "fasting glucose": {"low": 70.0, "high": 99.0, "unit": "mg/dL", "tags": ["weight_management", "energy"]},
    "tsh": {"low": 0.4, "high": 4.0, "unit": "mIU/L", "tags": ["hormonal_balance", "energy"]},
    "hemoglobin": {"low": 12.0, "high": 17.5, "unit": "g/dL", "tags": ["energy", "immunity"]},
    "ldl": {"low": 0.0, "high": 100.0, "unit": "mg/dL", "tags": ["weight_management", "gut_health"]},
}


def evaluate_biomarkers(biomarkers: List[BiomarkerItem]) -> Tuple[List[BiomarkerItem], List[str], List[str]]:
    """
    Evaluates numeric biomarker values against clinical thresholds, normalizes status,
    and maps abnormal findings to wellness health tags.
    """
    evaluated: List[BiomarkerItem] = []
    risk_flags: List[str] = []
    tags_set = set()

    for bm in biomarkers:
        name_l = bm.name.lower()
        status = bm.status.upper() if bm.status else "NORMAL"
        ref_range = bm.reference_range

        num_match = re.search(r"[-+]?\d*\.?\d+", str(bm.value))
        num_val = float(num_match.group()) if num_match else None

        for key, rule in BIOMARKER_TAG_RULES.items():
            if key in name_l and num_val is not None:
                low = float(rule["low"])
                high = float(rule["high"])
                ref_range = ref_range or f"{low}-{high} {rule['unit']}"
                if num_val < low:
                    status = "LOW"
                    risk_flags.append(f"Low {bm.name}: {bm.value} (ref {ref_range})")
                    tags_set.update(rule["tags"])  # type: ignore[arg-type]
                elif num_val > high:
                    status = "HIGH"
                    risk_flags.append(f"Elevated {bm.name}: {bm.value} (ref {ref_range})")
                    tags_set.update(rule["tags"])  # type: ignore[arg-type]
                else:
                    status = "NORMAL"
                break

        evaluated.append(
            BiomarkerItem(
                name=bm.name,
                value=bm.value,
                unit=bm.unit,
                reference_range=ref_range,
                status=status,
            )
        )

    if not tags_set:
        tags_set.add("immunity")
    return evaluated, risk_flags, sorted(tags_set)


def extract_biomarkers_from_file(file_bytes: bytes, mime_type: str) -> List[BiomarkerItem]:
    """
    Uses Gemini multimodal vision to extract structured biomarkers from an uploaded lab report.
    """
    prompt = (
        "Extract all clinical lab biomarkers from this report. "
        "Return ONLY valid JSON array of objects with keys: "
        "name, value, unit, reference_range, status (LOW, NORMAL, HIGH, CRITICAL)."
    )
    raw_text, _ = analyze_image_with_vision(file_bytes, mime_type, prompt)
    match = re.search(r"\[.*\]", raw_text, re.DOTALL)
    if not match:
        raise ValueError("Could not parse structured biomarkers from uploaded report.")
    parsed = json.loads(match.group())
    return [BiomarkerItem(**item) for item in parsed if isinstance(item, dict) and "name" in item]


def generate_lab_interpretation(
    biomarkers: List[BiomarkerItem],
    risk_flags: List[str],
    recommended_tags: List[str],
    profile: Optional[PatientProfile],
) -> str:
    summary_lines = [f"- {b.name}: {b.value} {b.unit or ''} [{b.status}]" for b in biomarkers]
    dosha_note = f"Assessed Dosha: {profile.dosha}." if profile and profile.dosha else "Dosha: Not yet assessed."
    prompt = (
        f"Patient Context: {dosha_note}\n"
        f"Biomarkers:\n" + "\n".join(summary_lines) + "\n"
        f"Flagged Abnormalities: {', '.join(risk_flags) if risk_flags else 'None'}\n"
        f"Mapped Focus Areas: {', '.join(recommended_tags)}\n\n"
        "Provide a concise, clinically safe nutritional & lifestyle interpretation (3-5 bullet points). "
        "Include a clear medical disclaimer to verify with a licensed physician."
    )
    system_prompt = (
        "You are McZEN AI Clinical Lab Interpreter. Summarize lab panels factually without diagnosing disease."
    )
    try:
        answer, _, _ = generate_chat_completion(system_prompt, prompt, temperature=0.2)
        return answer
    except Exception:
        if risk_flags:
            return (
                "Automated Clinical Summary:\n"
                + "\n".join(f"• {flag}" for flag in risk_flags)
                + f"\n• Suggested nutritional focus areas: {', '.join(recommended_tags)}."
                + "\n• Disclaimer: Educational clinical decision support only — confirm with a licensed physician."
            )
        return (
            "All parsed biomarkers appear within standard reference ranges. Maintain balanced whole-food nutrition and hydration."
        )
