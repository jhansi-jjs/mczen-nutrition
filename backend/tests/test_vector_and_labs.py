from models import PatientProfile, Product
from schemas import BiomarkerItem
from services.lab_service import evaluate_biomarkers
from services.llm_router import deterministic_fallback_embedding
from services.safety_service import evaluate_product_safety
from services.vector_service import cosine_similarity


def test_deterministic_embedding_and_cosine_similarity():
    v1 = deterministic_fallback_embedding("gut health bloating probiotics triphala")
    v2 = deterministic_fallback_embedding("gut health digestion probiotics")
    v3 = deterministic_fallback_embedding("menopause hot flashes bone calcium")
    assert len(v1) == 3072
    assert cosine_similarity(v1, v1) == 1.0
    assert cosine_similarity(v1, v2) > cosine_similarity(v1, v3)


def test_biomarker_evaluation_and_oncology_triage():
    # General abnormal markers -> DOCTOR_FOLLOWUP_RECOMMENDED
    items = [
        BiomarkerItem(name="Vitamin D3", value="14.5", unit="ng/mL"),
        BiomarkerItem(name="HbA1c", value="6.4", unit="%"),
        BiomarkerItem(name="Hemoglobin", value="14.0", unit="g/dL"),
    ]
    evaluated, flags, tags, cat, home_safe, doc_req, triage, _ = evaluate_biomarkers(items)
    statuses = {b.name: b.status for b in evaluated}
    assert statuses["Vitamin D3"] == "LOW"
    assert statuses["HbA1c"] == "HIGH"
    assert statuses["Hemoglobin"] == "NORMAL"
    assert len(flags) == 2
    assert home_safe is False
    assert doc_req is True
    assert triage == "DOCTOR_FOLLOWUP_RECOMMENDED"
    assert "bone_health" in tags

    # Early-stage oncology / screening marker -> URGENT_DOCTOR_REQUIRED
    onc_items = [
        BiomarkerItem(name="CA-125", value="68.0", unit="U/mL"),
        BiomarkerItem(name="Mammogram Impression", value="BI-RADS 4 suspicious nodule", unit=""),
    ]
    eval_onc, flags_onc, _, cat_onc, home_onc, doc_onc, triage_onc, reason_onc = evaluate_biomarkers(onc_items)
    assert cat_onc == "ONCOLOGY_SCREENING"
    assert home_onc is False
    assert doc_onc is True
    assert triage_onc == "URGENT_DOCTOR_REQUIRED"
    assert "ONCOLOGIST" in reason_onc.upper()
    assert len(flags_onc) >= 2

    # Ensure phytoestrogen product is flagged CONTRAINDICATED under oncology screening context
    lass = Product(name="Lass Health", ingredients="Soya Isoflavones (40%) (100 mg)")
    alert = evaluate_product_safety(lass, PatientProfile(full_name="Test", age=45), oncology_context="CA-125 BI-RADS 4")
    assert alert.severity == "CONTRAINDICATED"
