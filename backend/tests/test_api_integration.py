from unittest.mock import patch
from tests.conftest import register_and_login


def test_health_and_system_status(client):
    res_health = client.get("/health")
    assert res_health.status_code == 200
    assert res_health.json()["db_connected"] is True

    res_status = client.get("/system/status")
    assert res_status.status_code == 200
    assert "active_model" in res_status.json()


def test_zero_pricing_policy_across_catalog_endpoints(client):
    res_prod = client.get("/products")
    assert res_prod.status_code == 200
    products = res_prod.json()
    assert len(products) == 8
    forbidden = {"mrp", "dp", "ip", "price", "retail_price"}
    for p in products:
        assert forbidden.isdisjoint(set(p.keys()))
        assert p.get("description")
        assert p.get("why_to_use")
        if p["name"] == "Hale.O":
            assert "Chromium (35 mcg)" in (p.get("ingredients") or "")
        if p["name"] == "Lean Pro":
            assert "Chromium (25 mcg)" in (p.get("ingredients") or "")

    res_pharm = client.get("/pharmacy-products")
    assert res_pharm.status_code == 200
    pharm = res_pharm.json()
    assert len(pharm) >= 205
    for pp in pharm:
        assert forbidden.isdisjoint(set(pp.keys()))
        assert pp.get("active_ingredients")
        assert pp.get("why_to_use")
        assert pp.get("source_database")

    res_foods = client.get("/foods?limit=400")
    assert res_foods.status_code == 200
    food_items = res_foods.json()
    assert len(food_items) >= 200

    res_rules = client.get("/clinical/safety-rules")
    assert res_rules.status_code == 200
    assert len(res_rules.json()) >= 40

    res_food = client.get("/food-guidance")
    assert res_food.status_code == 200
    foods = res_food.json()
    assert len(foods) == 9
    for f in foods:
        assert "embedding" not in f


def test_patient_registration_has_null_dosha_and_scoping(client):
    p1_headers = register_and_login(client, "patient_a@test.com", "StrongPass123!", "PATIENT")
    p2_headers = register_and_login(client, "patient_b@test.com", "StrongPass123!", "PATIENT")

    me_1 = client.get("/auth/me", headers=p1_headers)
    assert me_1.status_code == 200
    prof_1 = me_1.json()["patient_profile"]
    assert prof_1["vata_percentage"] is None
    assert prof_1["pitta_percentage"] is None
    assert prof_1["kapha_percentage"] is None

    me_2 = client.get("/auth/me", headers=p2_headers)
    prof_2_id = me_2.json()["patient_profile"]["id"]

    # Patient A cannot read Patient B's history or lab reports
    forbidden_hist = client.get(f"/assessments/history?patient_id={prof_2_id}", headers=p1_headers)
    assert forbidden_hist.status_code == 403


def test_dosha_assessment_rag_sessions_labs_and_care_plans(client):
    p_headers = register_and_login(client, "patient_flow@test.com", "StrongPass123!", "PATIENT")
    d_headers = register_and_login(client, "doctor_flow@test.com", "StrongPass123!", "DOCTOR")
    s_headers = register_and_login(client, "specialist_flow@test.com", "StrongPass123!", "SPECIALIST")

    # Verify Admin role signup and /admin endpoints are completely disabled
    admin_reg = client.post("/auth/register", json={"email": "no_admin@test.com", "password": "StrongPass123!", "role": "ADMIN"})
    assert admin_reg.status_code == 422
    assert client.get("/admin/metrics", headers=d_headers).status_code == 404

    # 1. Submit real Dosha Assessment
    q_res = client.get("/assessments/questions")
    assert q_res.status_code == 200
    questions = q_res.json()["questions"]
    answers = [{"question_id": q["id"], "selected_dosha": "Pitta"} for q in questions]

    assess_res = client.post(
        "/assessments/dosha",
        headers=p_headers,
        json={
            "age": 34,
            "gender": "Female",
            "height_cm": 162,
            "weight_kg": 58,
            "sleep_hours": 7,
            "stress_rating": 6,
            "diet_quality_rating": 7,
            "caffeine_sensitive": True,
            "answers": answers,
        },
    )
    assert assess_res.status_code == 200
    assess_data = assess_res.json()
    assert assess_data["dominant_dosha"] == "Pitta"
    assert assess_data["pitta_percentage"] == 100.0
    assert assess_data["dosha_diet_guidance"] is not None

    # 2. RAG Ask with mocked LLM router + real vector search + safety alerts
    with patch("core.ai.generate_chat_completion", return_value=("Grounded answer recommending Abdo Health.", "gemini-3.6-flash", 42.5)):
        rag_res = client.post(
            "/rag/ask",
            headers=p_headers,
            json={"query": "What helps with gut health, bloating, and stress?"},
        )
    assert rag_res.status_code == 200
    rag_json = rag_res.json()
    assert rag_json["session_id"] is not None
    assert len(rag_json["sources"]) > 0
    assert all(0.0 <= s["relevance_score"] <= 1.0 for s in rag_json["sources"])

    # Verify session persisted
    sess_res = client.get("/rag/sessions", headers=p_headers)
    assert sess_res.status_code == 200
    assert len(sess_res.json()) >= 1

    # Verify clean error message when all LLMs fail
    with patch("core.ai.generate_chat_completion", side_effect=RuntimeError("Assistant temporarily unavailable. Please try again in a moment.")):
        err_res = client.post("/rag/ask", headers=p_headers, json={"query": "Test error handling"})
    assert err_res.status_code == 500
    assert err_res.json()["detail"] == "Assistant temporarily unavailable. Please try again in a moment."

    # 3. Manual Lab Panel analysis + Oncology Screening triage
    lab_res = client.post(
        "/labs/analyze-panel",
        headers=p_headers,
        json={
            "report_title": "Annual Blood Panel",
            "biomarkers": [{"name": "Vitamin D3", "value": "16", "unit": "ng/mL"}],
        },
    )
    assert lab_res.status_code == 201
    lab_data = lab_res.json()
    assert "bone_health" in lab_data["recommended_tags"]
    assert lab_data["doctor_visit_required"] is True
    assert len(lab_data["home_remedies"]) > 0
    assert len(lab_data["company_supplements"]) > 0
    assert len(lab_data["pharmacy_options"]) > 0
    assert len(lab_data["recommended_exercises"]) > 0
    assert len(lab_data["daily_regimen"]) == 4
    assert lab_data["treat_at_home_safe"] is False

    onc_res = client.post(
        "/labs/analyze-panel",
        headers=p_headers,
        json={
            "report_title": "Early Screening Panel",
            "biomarkers": [{"name": "PSA", "value": "7.5", "unit": "ng/mL"}],
        },
    )
    assert onc_res.status_code == 201
    assert onc_res.json()["report_category"] == "ONCOLOGY_SCREENING"
    assert onc_res.json()["triage_level"] == "URGENT_DOCTOR_REQUIRED"
    assert onc_res.json()["doctor_visit_required"] is True
    assert onc_res.json()["treat_at_home_safe"] is False

    # 4. Care Plan Generation -> Specialist Customize -> Doctor Review/Approve -> Patient Progress Tracker
    cp_res = client.post(
        "/care-plans/generate",
        headers=p_headers,
        json={"health_goals": ["stress", "gut_health"]},
    )
    assert cp_res.status_code == 201
    plan_id = cp_res.json()["id"]
    assert cp_res.json()["status"] == "DRAFT"
    assert len(cp_res.json()["pharmacy_regimen"]) > 0
    assert len(cp_res.json()["recommended_exercises"]) > 0

    patient_approve = client.patch(f"/care-plans/{plan_id}/review", headers=p_headers, json={"decision": "APPROVED"})
    assert patient_approve.status_code == 403

    spec_edit = client.patch(
        f"/care-plans/{plan_id}/specialist-customize",
        headers=s_headers,
        json={"seasonal_regimen": "Grishma cooling routine", "specialist_notes": "Pitta-calming foods set."},
    )
    assert spec_edit.status_code == 200
    assert spec_edit.json()["status"] == "SPECIALIST_REVIEWED"

    # Specialist cannot perform final Doctor sign-off
    spec_approve = client.patch(f"/care-plans/{plan_id}/review", headers=s_headers, json={"decision": "APPROVED"})
    assert spec_approve.status_code == 403

    doc_approve = client.patch(
        f"/care-plans/{plan_id}/review",
        headers=d_headers,
        json={"decision": "APPROVED", "doctor_review_notes": "Cleared by Dr. MD"},
    )
    assert doc_approve.status_code == 200
    assert doc_approve.json()["status"] == "APPROVED"

    prog_res = client.patch(
        f"/care-plans/{plan_id}/progress",
        headers=p_headers,
        json={"completed_days": [1, 2], "checked_tasks": {"morning": True}, "reminders_enabled": True},
    )
    assert prog_res.status_code == 200
    assert prog_res.json()["progress"]["completed_days"] == [1, 2]

    # 5. Clinician Roster, Chart Safety Alerts, SOAP Notes & Immutable Audit Trail
    assert client.get("/clinical/patients", headers=p_headers).status_code == 403
    roster = client.get("/clinical/patients", headers=d_headers)
    assert roster.status_code == 200
    patient_id = assess_data["patient_id"]
    chart_res = client.get(f"/clinical/patients/{patient_id}", headers=d_headers)
    assert chart_res.status_code == 200
    assert "safety_alerts" in chart_res.json()

    note_res = client.post(
        f"/clinical/patients/{patient_id}/notes",
        headers=d_headers,
        json={"subjective": "Patient reports mild bloating", "plan": "Continue Abdo Health 1 sachet daily"},
    )
    assert note_res.status_code == 201

    audit_res = client.get("/clinical/audit-logs", headers=d_headers)
    assert audit_res.status_code == 200
    assert len(audit_res.json()) > 0
    assert client.get("/clinical/audit-logs", headers=p_headers).status_code == 403


def test_deterministic_safety_gate_blocks_before_llm(client):
    preg_headers = register_and_login(client, "preg_gate@test.com", "StrongPass123!", "PATIENT")
    upd = client.put(
        "/auth/me/profile",
        headers=preg_headers,
        json={"age": 28, "gender": "Female", "is_pregnant_or_nursing": True, "current_medications": "Warfarin"},
    )
    assert upd.status_code == 200

    # Ask about Ashwagandha during pregnancy -> must block deterministically BEFORE LLM
    with patch("core.ai.generate_chat_completion", side_effect=AssertionError("LLM must NOT be invoked for CONTRAINDICATED gate!")):
        res = client.post(
            "/rag/ask",
            headers=preg_headers,
            json={"query": "Can I take Ashwagandha and Guggul right now?"},
        )
    assert res.status_code == 200
    body = res.json()
    assert body["blocked_by_safety_gate"] is True
    assert body["model_used"] == "deterministic-safety-gate"
    assert any(a["severity"] == "CONTRAINDICATED" for a in body["safety_alerts"])


def test_care_plan_multi_problem_differentiation(client):
    headers = register_and_login(client, "multi_prob@test.com", "StrongPass123!", "PATIENT")

    # Plan A: gut + skin/hair + detox + heart + weight loss (regression for screenshot bug)
    res_a = client.post(
        "/care-plans/generate",
        headers=headers,
        json={"health_goals": ["gut_health", "skin_hair", "detox", "heart_health", "weight_loss"]},
    )
    assert res_a.status_code == 201
    plan_a = res_a.json()
    assert "+1 more" in plan_a["title"]
    comp_names_a = [item["product_name"] for item in plan_a["regimen"]]
    pharm_names_a = [item["product_name"] for item in plan_a["pharmacy_regimen"]]
    assert comp_names_a[0] == "Hale.O"
    assert "Weizap" in comp_names_a
    assert "Abdo Health" in comp_names_a
    assert len(pharm_names_a) >= 5

    # Plan B: completely distinct problems -> distinct company + pharmacy set
    res_b = client.post(
        "/care-plans/generate",
        headers=headers,
        json={"health_goals": ["pcos", "pain_inflammation", "allergy"]},
    )
    assert res_b.status_code == 201
    plan_b = res_b.json()
    comp_names_b = [item["product_name"] for item in plan_b["regimen"]]
    pharm_names_b = [item["product_name"] for item in plan_b["pharmacy_regimen"]]
    assert comp_names_b[0] == "Cysteb"
    assert "Abdo Health" not in comp_names_b
    assert len(pharm_names_b) >= 4
    assert set(pharm_names_a) != set(pharm_names_b)


def test_skin_hair_supplements_catalog_safety_and_routine(client):
    res = client.get("/skin-hair-supplements?limit=600")
    assert res.status_code == 200
    items = res.json()
    assert len(items) >= 300
    assert any(it["brand"] == "Cetaphil" for it in items)
    assert any(it["brand"] == "Minimalist" for it in items)
    assert any(it["category"] == "hair" for it in items)
    assert any(it["category"] == "supplement" for it in items)
    # Zero pricing policy verification
    for sample in items[:15]:
        assert "price" not in sample
        assert "mrp" not in sample

    brands_res = client.get("/skin-hair-supplements/brands")
    assert brands_res.status_code == 200
    assert len(brands_res.json()) >= 20

    # Pregnant patient updates skin/hair/supplement fields & checks Retinol/Hydroquinone pre-LLM block
    preg_headers = register_and_login(client, "preg_derm@test.com", "StrongPass123!", "PATIENT")
    prof_upd = client.put(
        "/auth/me/profile",
        headers=preg_headers,
        json={
            "age": 29,
            "gender": "Female",
            "is_pregnant_or_nursing": True,
            "skin_type": "Sensitive / Dry",
            "skin_concerns": "Pregnancy melasma, redness",
            "hair_scalp_concerns": "Dry scalp",
            "current_supplements": "Folic Acid 400mcg",
        },
    )
    assert prof_upd.status_code == 200
    assert prof_upd.json()["skin_type"] == "Sensitive / Dry"

    with patch("core.ai.generate_chat_completion", side_effect=AssertionError("LLM must NOT be invoked for CONTRAINDICATED derm gate!")):
        rag_res = client.post(
            "/rag/ask",
            headers=preg_headers,
            json={"query": "Can I use Retinol serum and Hydroquinone cream right now?"},
        )
    assert rag_res.status_code == 200
    rag_body = rag_res.json()
    assert rag_body["blocked_by_safety_gate"] is True
    assert any(a["severity"] == "CONTRAINDICATED" for a in rag_body["safety_alerts"])

    # Layering conflict check (Retinol + Glycolic + Salicylic) + pregnancy screen
    retinol_items = [it for it in items if "retinol" in " ".join(it["key_active_ingredients"]).lower()]
    assert len(retinol_items) > 0
    check_res = client.post(
        "/skin-hair-supplements/safety-check",
        headers=preg_headers,
        json={
            "product_ids": [retinol_items[0]["id"]],
            "query_text": "Retinol 0.5% + Glycolic Acid 8% + Biotin 5000mcg",
        },
    )
    assert check_res.status_code == 200
    chk = check_res.json()
    assert chk["overall_status"] == "CONTRAINDICATED"
    assert chk["blocked"] is True
    assert any(a["rule_code"] == "SKIN_LAYERING_RETINOL_EXFOLIANTS" for a in chk["alerts"])

    # Care plan generation produces pregnancy-safe skin_hair_routine (never picks CONTRAINDICATED)
    cp_res = client.post(
        "/care-plans/generate",
        headers=preg_headers,
        json={"health_goals": ["skin_hair", "gut_health"]},
    )
    assert cp_res.status_code == 201
    cp_body = cp_res.json()
    assert len(cp_body["skin_hair_routine"]) >= 3
    for sr in cp_body["skin_hair_routine"]:
        assert sr["safety_status"] != "CONTRAINDICATED"
