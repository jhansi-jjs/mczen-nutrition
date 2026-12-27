from typing import Dict, List, Optional, Tuple
from models import PatientProfile
from schemas import SafetyAlert
from services.llm_router import (
    generate_chat_completion,
    get_embedding as router_get_embedding,
    get_embeddings_batch as router_get_embeddings_batch,
)


def get_embedding(text: str, allow_offline_fallback: bool = True) -> List[float]:
    return router_get_embedding(text, allow_offline_fallback=allow_offline_fallback)


def get_embeddings_batch(texts: List[str], allow_offline_fallback: bool = True) -> List[List[float]]:
    return router_get_embeddings_batch(texts, allow_offline_fallback=allow_offline_fallback)


def generate_clinical_answer(
    query: str,
    product_contexts: List[dict],
    patient_profile: Optional[PatientProfile] = None,
    safety_alerts: Optional[List[SafetyAlert]] = None,
    conversation_history: Optional[List[Dict[str, str]]] = None,
) -> Tuple[str, str, float]:
    """
    Formulates a grounded clinical decision support response using retrieved vector contexts,
    patient safety guardrails, and conversation history.
    Returns (answer_text, model_used, latency_ms).
    """
    system_prompt = (
        "You are McZEN AI, an Ayurvedic & Clinical Nutrition Decision Support System.\n"
        "Assist clinicians and patients using ONLY the provided Company Formulations, Pharmacy Medicines/Supplements, "
        "Dietary Guidance, Exercise Guidance, and Patient Safety Screening results.\n"
        "Structure your response clearly to cover:\n"
        "1. Description, exact ingredients, and why to use any matching Company or Pharmacy option.\n"
        "2. Can this be managed at home or is a Doctor visit / Prescription required? (Highlight urgent red flags clearly.)\n"
        "3. Recommended daily regimen, foods to favor/limit, and safe exercises.\n"
        "4. Prominent CAUTION / CONTRAINDICATED safety alerts if flagged. Never invent prices or fabricate ingredients."
    )

    sections: List[str] = ["KNOWLEDGE BASE CONTEXTS:"]
    for p in product_contexts:
        sections.append(
            f"- [{p.get('type', 'Product')}] {p.get('name')}\n"
            f"  Category: {p.get('category', 'N/A')}\n"
            f"  Description / Why to Use: {p.get('description', 'N/A')}\n"
            f"  Ingredients: {p.get('ingredients', 'N/A')}\n"
            f"  Benefits / Limit: {p.get('benefits', 'N/A')}\n"
            f"  Regimen / Dosage: {p.get('dosage', 'N/A')}\n"
            f"  Warnings / Side Effects: {p.get('side_effects', 'N/A')}"
        )

    if patient_profile is not None:
        dosha_status = (
            f"{patient_profile.dosha} (V:{patient_profile.vata_percentage}% P:{patient_profile.pitta_percentage}% K:{patient_profile.kapha_percentage}%)"
            if patient_profile.vata_percentage is not None
            else "Not yet assessed"
        )
        sections.append(
            "\nPATIENT CLINICAL PROFILE:\n"
            f"- Age: {patient_profile.age or 'Unknown'}, Gender: {patient_profile.gender or 'Unknown'}\n"
            f"- Dosha Status: {dosha_status}\n"
            f"- Allergies: {patient_profile.allergies or 'None recorded'}\n"
            f"- Medications: {patient_profile.current_medications or 'None recorded'}\n"
            f"- Chronic Conditions: {patient_profile.chronic_conditions or 'None recorded'}\n"
            f"- Pregnant/Nursing: {bool(patient_profile.is_pregnant_or_nursing)}"
        )

    if safety_alerts:
        alert_lines = [f"- {a.product_name}: {a.severity} — {a.reason}" for a in safety_alerts]
        sections.append("\nSAFETY SCREENING ALERTS:\n" + "\n".join(alert_lines))

    if conversation_history:
        hist_lines = [f"{m['sender'].upper()}: {m['content']}" for m in conversation_history[-6:]]
        sections.append("\nRECENT CONVERSATION:\n" + "\n".join(hist_lines))

    sections.append(f"\nCURRENT QUESTION: {query}")
    user_message = "\n".join(sections)

    return generate_chat_completion(system_prompt, user_message, temperature=0.2)
