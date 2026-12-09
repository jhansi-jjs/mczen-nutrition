from schemas import BiomarkerItem
from services.lab_service import evaluate_biomarkers
from services.llm_router import deterministic_fallback_embedding
from services.vector_service import cosine_similarity


def test_deterministic_embedding_and_cosine_similarity():
    v1 = deterministic_fallback_embedding("gut health bloating probiotics triphala")
    v2 = deterministic_fallback_embedding("gut health digestion probiotics")
    v3 = deterministic_fallback_embedding("menopause hot flashes bone calcium")
    assert len(v1) == 3072
    assert cosine_similarity(v1, v1) == 1.0
    assert cosine_similarity(v1, v2) > cosine_similarity(v1, v3)


def test_biomarker_evaluation_and_tag_mapping():
    items = [
        BiomarkerItem(name="Vitamin D3", value="14.5", unit="ng/mL"),
        BiomarkerItem(name="HbA1c", value="6.4", unit="%"),
        BiomarkerItem(name="Hemoglobin", value="14.0", unit="g/dL"),
    ]
    evaluated, flags, tags = evaluate_biomarkers(items)
    statuses = {b.name: b.status for b in evaluated}
    assert statuses["Vitamin D3"] == "LOW"
    assert statuses["HbA1c"] == "HIGH"
    assert statuses["Hemoglobin"] == "NORMAL"
    assert len(flags) == 2
    assert "bone_health" in tags
    assert "weight_management" in tags
