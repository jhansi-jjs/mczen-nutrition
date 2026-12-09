# Software Requirements Specification (SRS)
## McZEN AI — Ayurvedic Clinical Decision Support & Personalized Nutrition Platform (v2.0)

### 1. Introduction
#### 1.1 Purpose
This Software Requirements Specification (SRS) defines the functional, non-functional, interface, and security requirements for **McZEN AI**, a commercial-grade Clinical Decision Support System (CDSS) and personalized Ayurvedic wellness SaaS platform built for clinicians (Doctors, Nutritionists), Patients, and Clinical Administrators.

#### 1.2 Scope
McZEN AI combines Retrieval-Augmented Generation (RAG) over an embedded product and dietary knowledge base (`pgvector` / NumPy cosine search), deterministic clinical contraindication guardrails, a 12-domain Ayurvedic Prakriti (Dosha) assessment engine, multimodal lab biomarker analysis, 30-day personalized care plan generation, and role-based clinical workflows.

#### 1.3 User Personas & Roles (`UserRole`)
| Role | Responsibilities & Permissions |
| :--- | :--- |
| `PATIENT` | Self-registration, 12-question Dosha assessment, personal safety profile management, lab panel analysis, multi-turn AI clinical chat, draft care plan generation & PDF print. Strictly isolated to own records. |
| `DOCTOR` / `NUTRITIONIST` | All patient capabilities + view Patient Roster, inspect patient clinical charts, author SOAP Clinical Notes, approve Care Plans (`DRAFT` -> `APPROVED`), conduct patient-scoped CDSS queries. |
| `ADMIN` | Full catalog CRUD (`products`, `food_guidance`), trigger vector re-indexing, inspect system telemetry (`/admin/metrics`) and immutable clinical audit logs (`/admin/audit-logs`). |

---

### 2. Functional Requirements

| Req ID | Requirement | Module / Endpoint | Priority |
| :--- | :--- | :--- | :--- |
| **FR-01** | **Authentication & Registration**: Users register with email, password (bcrypt), and role; signup explicitly initializes an empty `PatientProfile` with `NULL` dosha percentages. JWT Bearer tokens authenticate protected endpoints. | `api/auth.py` (`/auth/register`, `/auth/login`, `/auth/me`) | High |
| **FR-02** | **Prakriti (Dosha) Assessment Engine**: System presents 12 weighted constitutional questions plus biometrics and calculates normalized `vata_percentage`, `pitta_percentage`, `kapha_percentage`, `dominant_dosha`, `bmi`, `sleep_score`, `nutrition_score`, `disease_risk_score`, and `health_score`. | `api/assessments.py`, `services/dosha_service.py` | High |
| **FR-03** | **Strict Unassessed State & Gated Dosha Diet**: Unassessed users display a "Not Yet Assessed" UI state. Classical `DOSHA_GENERAL_GUIDANCE` is unlocked only after a real assessment exists. | `services/dosha_service.py`, `DoshaAnalyticsCard.tsx` | High |
| **FR-04** | **Hybrid RAG Search & Multi-Turn Persistence**: `/rag/ask` embeds user queries, retrieves top-k `Product` and `FoodGuidance` records with cosine similarity scores, attaches recent conversation history, and persists `ChatSession` & `ChatMessage` rows. | `api/rag.py`, `services/vector_service.py` | High |
| **FR-05** | **Clinical Safety & Contraindication Guardrails**: Every retrieved or planned formulation is screened against patient age (`<12`), pregnancy/nursing, caffeine sensitivity, allergies (e.g., soy), and medications (`Piperine`/`Curcumin`/`Guggul` interactions), returning `SAFE`, `CAUTION`, or `CONTRAINDICATED`. | `services/safety_service.py` | Critical |
| **FR-06** | **Multi-Model LLM Resilience & Clean Errors**: Primary inference uses `gemini-3.6-flash` (`google-genai`) with automatic fallback to Groq (`llama-3.3-70b-versatile`) or OpenAI (`gpt-4o-mini`). Failures return clean HTTP 500 copy (`"Assistant temporarily unavailable. Please try again in a moment."`). | `services/llm_router.py`, `core/ai.py` | High |
| **FR-07** | **Lab Report OCR & Biomarker Analyzer**: Accepts uploaded lab images/PDFs (Gemini Vision OCR) or manual panels; flags abnormal markers (`LOW`/`HIGH`) against clinical thresholds and maps to wellness health tags. | `api/labs.py`, `services/lab_service.py` | Medium |
| **FR-08** | **Personalized Care Plan & PDF Export**: Generates safety-screened Morning/Afternoon/Evening supplement schedules + dietary foods to favor/limit; clinicians approve plans; UI supports clean print/PDF export. | `api/care_plans.py`, `services/care_plan_service.py` | High |
| **FR-09** | **Clinician Roster & SOAP Notes**: Doctors/Nutritionists search patients, inspect clinical charts, and record SOAP notes (`Subjective`, `Objective`, `Assessment`, `Plan`). | `api/clinical.py` | Medium |
| **FR-10** | **Admin Catalog & Audit Trail**: Admins manage formulations, re-index embeddings, monitor LLM latency metrics, and inspect `AuditLog` entries. | `api/products.py`, `api/food.py`, `api/admin.py` | Medium |
| **FR-11** | **Zero-Pricing Policy**: No retail, MRP, DP, or IP pricing fields may be stored in DB, serialized in Pydantic schemas, or rendered in the frontend. | `models.py`, `schemas.py` | Critical |

---

### 3. Non-Functional Requirements

| Req ID | Category | Specification |
| :--- | :--- | :--- |
| **NFR-01** | **Portability & Reliability** | Dual-mode DB layer (`PostgreSQL + pgvector` for cloud/Docker, automatic `SQLite + NumPy` cosine fallback when `DB_MODE=auto` and Postgres is unreachable). |
| **NFR-02** | **Security & Privacy** | Passwords hashed with `bcrypt`; JWT HS256 auth; strict patient-scoping (`403 Forbidden` on cross-patient access); role guards (`require_roles`). |
| **NFR-03** | **Observability** | Request correlation IDs (`X-Request-ID`), process timing (`X-Process-Time-Ms`), `/health` probe, and persistent `AuditLog`. |
| **NFR-04** | **Maintainability** | Layered architecture (`api -> services -> models/core`), Alembic versioned migrations, strict TypeScript (`tsc --noEmit`), and automated CI. |
