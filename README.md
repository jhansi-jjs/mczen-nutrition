# McZEN AI — Ayurvedic Clinical Decision Support & Personalized Nutrition Platform

**McZEN AI** is a full-stack Clinical Decision Support System (CDSS) combining Retrieval-Augmented Generation (RAG), deterministic clinical safety guardrails, Prakriti (Dosha) constitutional profiling, multimodal lab biomarker interpretation, and role-based clinical workflows.

---

## Core Capabilities

- **Prakriti (Dosha) Assessment Engine**: 12-domain weighted questionnaire + biometrics (`BMI`, `sleep_score`, `nutrition_score`, `disease_risk_score`, `health_score`), unlocking personalized constitutional dietary guidance only after real assessment.
- **Clinical Safety & Contraindication Guardrails**: Automated screening across age (`<12`), pregnancy/lactation, caffeine sensitivity, allergens (e.g., soy), and herb–medication interactions (`SAFE`, `CAUTION`, `CONTRAINDICATED`).
- **Hybrid RAG Consultation & Multi-Model Router**: Semantic vector search (`pgvector` / NumPy cosine similarity) over McZEN formulations & dietary food guidance, persistent multi-turn chat sessions, and multi-provider resilience (`gemini-3.6-flash` primary with Groq/OpenAI fallback).
- **Lab Report OCR & Biomarker Analyzer**: Upload lab report images/PDFs (Gemini Vision) or input biomarker panels manually to flag abnormalities and map nutritional focus areas.
- **30-Day Personalized Care Plans & PDF Export**: Generates safety-screened formulation schedules + dietary plans, clinician approval workflow, and print-ready clinical summary export.
- **Role-Based Portals**: Dedicated workflows for **Patients**, **Doctors / Nutritionists** (Patient Roster, SOAP Clinical Notes, Plan Approval), and **Admins** (Catalog CRUD, Vector Re-indexing, LLM Telemetry, Audit Trail).
- **Zero-Pricing Policy**: Strictly excludes MRP/DP/IP/retail pricing across database models, Pydantic schemas, API payloads, and UI.

---

## Architecture & Software Engineering Artifacts

- [Software Requirements Specification (SRS)](docs/SRS.md)
- [System Architecture, ER & Sequence Diagrams](docs/ARCHITECTURE.md)
- [Test Plan & Requirements Traceability Matrix](docs/TEST_PLAN.md)
- CI Pipeline: [`.github/workflows/ci.yml`](.github/workflows/ci.yml)
- Database Migrations: [`backend/alembic/`](backend/alembic/)

---

## Quick Start

### Option 1: Docker Compose (Recommended for Production / Evaluators)
```bash
cp .env.example backend/.env
# Add your GEMINI_API_KEY in backend/.env
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API & Swagger Docs: `http://localhost:8001/docs`

### Option 2: Local Development (Supports Cloud Postgres + Automatic SQLite Fallback)
```bash
# 1. Backend
cd backend
.\venv\Scripts\activate
alembic upgrade head
uvicorn main:app --host 0.0.0.0 --port 8001

# 2. Frontend
cd frontend
npm install
npm run dev
```

### Running Tests
```bash
cd backend
pytest -v --cov=. --cov-report=term-missing
```
