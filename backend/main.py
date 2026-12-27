from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from api import assessments, auth, care_plans, clinical, food, foods, labs, pharmacy, products, rag, skin_hair
from core.config import settings
from core.exceptions import sqlalchemy_exception_handler, unhandled_exception_handler
from core.logging import RequestContextMiddleware, logger
from database import ACTIVE_DB_BACKEND, Base, SessionLocal, engine
from seed_knowledge import ensure_seeded


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        if ACTIVE_DB_BACKEND == "postgresql":
            with engine.connect() as conn:
                conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector;"))
                conn.commit()
        Base.metadata.create_all(bind=engine)
        db = SessionLocal()
        try:
            ensure_seeded(db, force_reseed=False)
        finally:
            db.close()
        logger.info("Startup complete using DB backend: %s", ACTIVE_DB_BACKEND)
    except Exception as exc:
        logger.warning("Startup DB initialization warning: %s", exc)
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.APP_VERSION,
    description="McZEN AI Ayurvedic Clinical Decision Support & Personalized Wellness Platform API",
    lifespan=lifespan,
)

# Request correlation & timing middleware
app.add_middleware(RequestContextMiddleware)

# CORS middleware
cors_origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3001",
    "http://localhost:8000",
    "http://localhost:8001",
]
if settings.BACKEND_CORS_ORIGINS:
    for origin in settings.BACKEND_CORS_ORIGINS:
        if str(origin) not in cors_origins:
            cors_origins.append(str(origin))

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global exception handlers (ensure clean JSON responses inside CORS stack)
app.add_exception_handler(SQLAlchemyError, sqlalchemy_exception_handler)
app.add_exception_handler(Exception, unhandled_exception_handler)


@app.get("/")
def root():
    return {
        "message": "Welcome to McZEN AI Clinical Decision Support API",
        "version": settings.APP_VERSION,
        "db_backend": ACTIVE_DB_BACKEND,
    }


@app.get("/health", tags=["System"])
def health_check():
    db_ok = False
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False
    return {
        "status": "ok" if db_ok else "degraded",
        "db_connected": db_ok,
        "db_backend": ACTIVE_DB_BACKEND,
        "active_model": settings.GEMINI_MODEL,
        "version": settings.APP_VERSION,
    }


# Register Routers
app.include_router(auth.router)
app.include_router(assessments.router)
app.include_router(rag.router)
app.include_router(labs.router)
app.include_router(care_plans.router)
app.include_router(clinical.router)
app.include_router(products.router)
app.include_router(pharmacy.router)
app.include_router(food.router)
app.include_router(foods.router)
app.include_router(skin_hair.router)
