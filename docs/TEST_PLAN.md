# Software Test Plan & Verification Report
## McZEN AI Clinical Decision Support Platform (v2.0)

### 1. Test Strategy
Testing spans three levels:
1. **Unit Tests (`backend/tests/test_dosha_and_safety.py`, `test_vector_and_labs.py`)**: Verify weighted Prakriti math, BMI formulas, clinical contraindication rules, cosine similarity ranking, deterministic embedding fallback, and biomarker threshold classification.
2. **Integration & Security Tests (`backend/tests/test_api_integration.py`)**: Execute end-to-end FastAPI `TestClient` flows against an isolated SQLite database covering auth, RBAC isolation, zero-pricing compliance, Dosha assessment persistence, RAG sessions + error handling, Lab panel evaluation, Care plan approval workflows, Clinical notes, and Admin telemetry.
3. **Frontend Static & Build Verification**: TypeScript strict checking (`npx tsc --noEmit`), ESLint (`npm run lint`), and Next.js production compilation (`npm run build`), plus Alembic migration verification (`alembic upgrade head`).

---

### 2. Requirements Traceability Matrix (RTM)

| Req ID | Requirement Summary | Verification Test Case(s) | Status |
| :--- | :--- | :--- | :--- |
| **FR-01** | Auth registration with nullable dosha fields | `test_patient_registration_has_null_dosha_and_scoping` | Verified |
| **FR-02 / FR-03** | 12-question Dosha scoring & BMI calculation | `test_dosha_assessment_normalization_and_bmi`, `test_dosha_assessment_invalid_choice_raises` | Verified |
| **FR-04 / FR-06** | Hybrid RAG search, persistent sessions & error handling | `test_dosha_assessment_rag_sessions_labs_and_care_plans`, `test_deterministic_embedding_and_cosine_similarity` | Verified |
| **FR-05** | Clinical safety screening (age, pregnancy, soy, caffeine, meds) | `test_safety_pediatric_and_pregnancy_contraindications`, `test_safety_soy_allergy_and_caffeine_caution`, `test_safety_medication_interaction_and_safe` | Verified |
| **FR-07** | Biomarker evaluation & health tag mapping | `test_biomarker_evaluation_and_tag_mapping`, `test_dosha_assessment_rag_sessions_labs_and_care_plans` | Verified |
| **FR-08 / FR-09 / FR-10** | Care plan generation/approval, RBAC & Admin telemetry | `test_dosha_assessment_rag_sessions_labs_and_care_plans` | Verified |
| **FR-11** | Zero-pricing enforcement across API responses | `test_zero_pricing_policy_across_catalog_endpoints` | Verified |
| **NFR-02** | Cross-patient access isolation (`403 Forbidden`) | `test_patient_registration_has_null_dosha_and_scoping` | Verified |
| **NFR-03** | Health readiness & status endpoints | `test_health_and_system_status` | Verified |

---

### 3. How to Run Tests Locally

```bash
# Backend unit + integration tests with coverage
cd backend
venv\Scripts\python.exe -m pytest -v --cov=. --cov-report=term-missing

# Alembic migration verification
set DB_MODE=sqlite
alembic upgrade head

# Frontend static & build checks
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```
