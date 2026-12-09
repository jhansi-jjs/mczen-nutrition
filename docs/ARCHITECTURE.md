# System Architecture & Design Specification
## McZEN AI Clinical Decision Support Platform (v2.0)

### 1. High-Level Layered Architecture
McZEN AI follows a **3-tier modular service-oriented architecture** separating presentation (Next.js 15 App Router), HTTP API & RBAC enforcement (FastAPI routers), clinical domain services (`services/`), and persistence (`models.py`, `database.py`, `alembic/`).

```mermaid
flowchart LR
    Client["Next.js 15 SaaS Frontend (Port 3000)"] -->|REST + JWT Bearer| Middleware["FastAPI Middleware (RequestID + CORS + Error Handlers)"]
    Middleware --> Routers["API Routers (auth, assessments, rag, labs, care_plans, clinical, products, food, admin)"]
    Routers --> Services["Domain Services"]
    Services --> Dosha["dosha_service.py (12-Domain Scoring)"]
    Services --> Safety["safety_service.py (Contraindication Guardrails)"]
    Services --> Vector["vector_service.py (Cosine Similarity Search)"]
    Services --> LLM["llm_router.py (Gemini 3.6 -> Groq -> OpenAI)"]
    Services --> Lab["lab_service.py (Vision OCR + Biomarker Rules)"]
    Services --> Care["care_plan_service.py (30-Day Regimen Builder)"]
    Services --> Audit["audit_service.py"]
    Vector --> DB[("PostgreSQL + pgvector OR Local SQLite")]
    Routers --> DB
```

---

### 2. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    USERS ||--|| PATIENT_PROFILES : "has profile"
    USERS ||--o{ CHAT_SESSIONS : "owns"
    PATIENT_PROFILES ||--o{ ASSESSMENTS : "completes"
    PATIENT_PROFILES ||--o{ LAB_REPORTS : "uploads"
    PATIENT_PROFILES ||--o{ CARE_PLANS : "receives"
    PATIENT_PROFILES ||--o{ CLINICAL_NOTES : "has notes"
    CHAT_SESSIONS ||--o{ CHAT_MESSAGES : "contains"

    USERS {
        int id PK
        string email UK
        string hashed_password
        enum role
        bool is_active
    }
    PATIENT_PROFILES {
        int id PK
        int user_id FK
        string full_name
        int age
        float bmi
        string dosha
        float vata_percentage
        float pitta_percentage
        float kapha_percentage
        text allergies
        text current_medications
        bool is_pregnant_or_nursing
        bool caffeine_sensitive
    }
    PRODUCTS {
        int id PK
        string name
        string category
        text ingredients
        text benefits
        text warnings
        vector embedding
    }
    FOOD_GUIDANCE {
        int id PK
        string health_tag
        text foods_to_favor
        text foods_to_limit
        vector embedding
    }
    ASSESSMENTS {
        int id PK
        int patient_id FK
        string dominant_dosha
        float nutrition_score
        float sleep_score
        float disease_risk_score
    }
    LAB_REPORTS {
        int id PK
        int patient_id FK
        string filename
        text biomarkers_json
        text risk_flags_json
    }
    CARE_PLANS {
        int id PK
        int patient_id FK
        string status
        text regimen_json
        text dietary_plan_json
    }
```

---

### 3. RAG + Safety Screening Sequence Diagram

```mermaid
sequenceDiagram
    actor User as Patient / Clinician
    participant UI as Next.js Dashboard
    participant API as POST /rag/ask
    participant Vec as vector_service
    participant Safe as safety_service
    participant LLM as llm_router
    participant DB as Postgres / SQLite

    User->>UI: Submits clinical question
    UI->>API: POST /rag/ask (JWT + query + session_id)
    API->>DB: Resolve patient_profile & save user ChatMessage
    API->>LLM: get_embedding(query)
    API->>Vec: search_products() & search_food_guidance()
    Vec->>DB: Cosine distance / NumPy similarity
    Vec-->>API: Top-k ranked formulations + food guidance
    API->>Safe: screen_products_for_patient(products, profile)
    Safe-->>API: SafetyAlert[] (SAFE / CAUTION / CONTRAINDICATED)
    API->>LLM: generate_chat_completion(contexts, profile, alerts, history)
    LLM-->>API: Grounded answer + model_used + latency_ms
    API->>DB: Persist AI ChatMessage & AuditLog
    API-->>UI: 200 OK (answer, sources, safety_alerts, session_id)
```

---

### 4. Security & Zero-Pricing Controls
1. **Strict Patient Scoping**: `resolve_target_patient_profile` in `backend/api/deps.py` rejects cross-patient queries by `PATIENT` users with `403 Forbidden`.
2. **RBAC Guards**: `require_roles(...)` protects `/clinical/*`, `/care-plans/{id}/approve`, `/products` write routes, and `/admin/*`.
3. **Zero Pricing Enforcement**: `Product` model and `ProductResponse` schema omit all retail/distributor pricing columns (`mrp`, `dp`, `ip`, `price`) at both ORM and serialization layers.
4. **Database Resilience**: `backend/database.py` implements an `EmbeddingVector(3072)` SQLAlchemy `TypeDecorator`, transparently storing `Vector(3072)` in PostgreSQL and JSON-encoded vectors in SQLite when `DB_MODE=auto` detects unreachable Postgres.
