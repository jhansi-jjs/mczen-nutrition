import json
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from api.deps import get_current_active_user, resolve_target_patient_profile
from core.ai import generate_clinical_answer, get_embedding
from database import get_db
from models import ChatMessage, ChatSession, User
from schemas import (
    ChatMessageResponse,
    ChatSessionCreate,
    ChatSessionResponse,
    RAGProductSource,
    RAGQueryRequest,
    RAGQueryResponse,
    SafetyAlert,
)
from services.audit_service import log_audit
from services.exercise_service import EXERCISE_PLAYBOOK
from services.safety_service import screen_products_for_patient
from services.vector_service import search_food_guidance, search_pharmacy_products, search_products

router = APIRouter(prefix="/rag", tags=["AI Knowledge Base"])


def _serialize_message(msg: ChatMessage) -> ChatMessageResponse:
    sources = json.loads(msg.sources_json) if msg.sources_json else []
    alerts = json.loads(msg.safety_alerts_json) if msg.safety_alerts_json else []
    return ChatMessageResponse(
        id=msg.id,
        session_id=msg.session_id,
        sender=msg.sender,
        content=msg.content,
        sources=[RAGProductSource(**s) for s in sources],
        safety_alerts=[SafetyAlert(**a) for a in alerts],
        model_used=msg.model_used,
        latency_ms=msg.latency_ms,
        created_at=msg.created_at,
    )


@router.get("/sessions", response_model=List[ChatSessionResponse])
def list_chat_sessions(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    sessions = (
        db.query(ChatSession)
        .filter(ChatSession.user_id == current_user.id)
        .order_by(ChatSession.updated_at.desc())
        .all()
    )
    return [
        ChatSessionResponse(
            id=s.id,
            user_id=s.user_id,
            patient_id=s.patient_id,
            title=s.title,
            created_at=s.created_at,
            updated_at=s.updated_at,
            messages=[_serialize_message(m) for m in s.messages],
        )
        for s in sessions
    ]


@router.post("/sessions", response_model=ChatSessionResponse, status_code=status.HTTP_201_CREATED)
def create_chat_session(
    payload: ChatSessionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    target_profile = resolve_target_patient_profile(db, current_user, payload.patient_id)
    session = ChatSession(
        user_id=current_user.id,
        patient_id=target_profile.id,
        title=payload.title or "New Clinical Consultation",
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return ChatSessionResponse(
        id=session.id,
        user_id=session.user_id,
        patient_id=session.patient_id,
        title=session.title,
        created_at=session.created_at,
        updated_at=session.updated_at,
        messages=[],
    )


@router.get("/sessions/{session_id}", response_model=ChatSessionResponse)
def get_chat_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    session = (
        db.query(ChatSession)
        .filter(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found")
    return ChatSessionResponse(
        id=session.id,
        user_id=session.user_id,
        patient_id=session.patient_id,
        title=session.title,
        created_at=session.created_at,
        updated_at=session.updated_at,
        messages=[_serialize_message(m) for m in session.messages],
    )


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_chat_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    session = (
        db.query(ChatSession)
        .filter(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found")
    db.delete(session)
    db.commit()


@router.post("/ask", response_model=RAGQueryResponse)
def ask_mczen_ai(
    request: RAGQueryRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """
    Performs hybrid semantic vector search across Products and FoodGuidance,
    evaluates patient clinical safety guardrails, persists conversation turns,
    and returns grounded AI clinical decision support.
    """
    target_profile = resolve_target_patient_profile(db, current_user, request.patient_id)

    # Resolve or create persistent chat session
    session: ChatSession | None = None
    if request.session_id is not None:
        session = (
            db.query(ChatSession)
            .filter(ChatSession.id == request.session_id, ChatSession.user_id == current_user.id)
            .first()
        )
        if not session:
            raise HTTPException(status_code=404, detail="Chat session not found")
    else:
        short_title = (request.query[:45] + "...") if len(request.query) > 45 else request.query
        session = ChatSession(
            user_id=current_user.id,
            patient_id=target_profile.id,
            title=short_title,
        )
        db.add(session)
        db.commit()
        db.refresh(session)

    history = [{"sender": m.sender, "content": m.content} for m in session.messages]

    # Persist user message
    user_msg = ChatMessage(session_id=session.id, sender="user", content=request.query)
    db.add(user_msg)
    db.commit()

    # 1. Generate embedding
    try:
        query_embedding = get_embedding(request.query, allow_offline_fallback=True)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Assistant temporarily unavailable. Please try again in a moment.",
        )

    # 2. Vector similarity search across Company Products, Pharmacy Medicines/Supplements & Food Guidance
    product_hits = search_products(db, query_embedding, limit=3)
    pharmacy_hits = search_pharmacy_products(db, query_embedding, limit=2)
    food_hits = search_food_guidance(db, query_embedding, limit=2)

    if not product_hits and not pharmacy_hits and not food_hits:
        return RAGQueryResponse(
            answer="I'm sorry, I could not find any Ayurvedic products, pharmacy references, or dietary guidelines in the knowledge base related to your query.",
            sources=[],
            safety_alerts=[],
            session_id=session.id,
        )

    # 3. Screen retrieved products against patient safety profile
    matched_products = [p for p, _ in product_hits]
    safety_alerts = screen_products_for_patient(matched_products, target_profile, oncology_context=request.query)

    # 4. Build grounded contexts & ranked sources
    contexts = []
    sources: List[RAGProductSource] = []

    for product, score in product_hits:
        contexts.append(
            {
                "type": "Company Product / Formulation",
                "name": product.name,
                "category": product.category,
                "description": f"{product.description or ''} Why to use: {product.why_to_use or ''}",
                "ingredients": product.ingredients,
                "benefits": product.benefits,
                "dosage": product.dosage or product.usage,
                "side_effects": product.side_effects or product.warnings,
            }
        )
        sources.append(
            RAGProductSource(
                id=product.id,
                name=product.name,
                source_type="product",
                category=product.category,
                relevance_score=score,
            )
        )

    for pharm, score in pharmacy_hits:
        rx_label = "PRESCRIPTION REQUIRED (Doctor Consult Mandatory)" if pharm.prescription_required else "OTC Pharmacy Option"
        contexts.append(
            {
                "type": f"Pharmacy Medicine / Supplement ({rx_label})",
                "name": f"{pharm.name} ({pharm.generic_name or ''})",
                "category": pharm.drug_class or pharm.category,
                "description": f"{pharm.description or ''} Why to use: {pharm.why_to_use or ''}",
                "ingredients": pharm.active_ingredients,
                "benefits": pharm.why_to_use,
                "dosage": pharm.typical_regimen,
                "side_effects": pharm.warnings,
            }
        )
        sources.append(
            RAGProductSource(
                id=pharm.id,
                name=f"Pharmacy: {pharm.name}",
                source_type="pharmacy",
                category="Rx Required" if pharm.prescription_required else "Pharmacy OTC",
                relevance_score=score,
            )
        )

    for food, score in food_hits:
        ex_rec = EXERCISE_PLAYBOOK.get(food.health_tag)
        ex_text = f"{ex_rec.name} ({ex_rec.duration}, {ex_rec.frequency}) — {ex_rec.why_it_helps}" if ex_rec else "Moderate daily walking"
        contexts.append(
            {
                "type": "Nutritional, Home Remedy & Exercise Guidance",
                "name": f"Home & Diet Protocol ({food.health_tag.replace('_', ' ').title()})",
                "category": food.health_tag,
                "description": f"Recommended Exercise: {ex_text}",
                "ingredients": f"Foods to favor: {food.foods_to_favor}",
                "benefits": f"Foods to limit: {food.foods_to_limit}",
                "dosage": f"Related catalog items: {food.related_products}",
                "side_effects": "General wellness nutrition & exercise guidance.",
            }
        )
        sources.append(
            RAGProductSource(
                id=food.id,
                name=f"Diet & Exercise: {food.health_tag.replace('_', ' ').title()}",
                source_type="food_guidance",
                category="Home & Exercise",
                relevance_score=score,
            )
        )

    # 5. Call multi-model LLM router
    try:
        clinical_answer, model_used, latency_ms = generate_clinical_answer(
            query=request.query,
            product_contexts=contexts,
            patient_profile=target_profile,
            safety_alerts=safety_alerts,
            conversation_history=history,
        )
    except RuntimeError:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Assistant temporarily unavailable. Please try again in a moment.",
        )

    # Persist AI message
    ai_msg = ChatMessage(
        session_id=session.id,
        sender="ai",
        content=clinical_answer,
        sources_json=json.dumps([s.model_dump() for s in sources]),
        safety_alerts_json=json.dumps([a.model_dump() for a in safety_alerts]),
        model_used=model_used,
        latency_ms=latency_ms,
    )
    db.add(ai_msg)
    db.commit()

    log_audit(
        db,
        current_user,
        "RAG_QUERY",
        "chat_session",
        str(session.id),
        {"model_used": model_used, "latency_ms": latency_ms},
    )

    return RAGQueryResponse(
        answer=clinical_answer,
        sources=sources,
        safety_alerts=safety_alerts,
        session_id=session.id,
        model_used=model_used,
        latency_ms=latency_ms,
    )
