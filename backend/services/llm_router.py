import hashlib
import math
import time
from typing import Dict, List, Optional, Tuple
from google import genai
from google.genai import types as genai_types
from core.config import settings
from core.logging import logger


def _get_gemini_client():
    if not settings.GEMINI_API_KEY:
        return None
    return genai.Client(api_key=settings.GEMINI_API_KEY)


def deterministic_fallback_embedding(text: str, dim: int = 3072) -> List[float]:
    """
    Deterministic L2-normalized projection vector used ONLY when external embedding APIs
    are offline (e.g. local restricted Wi-Fi seeding or unit tests).
    """
    vec = [0.0] * dim
    tokens = [t.strip(".,:;!?()[]{}").lower() for t in text.split() if t.strip()]
    if not tokens:
        vec[0] = 1.0
        return vec
    for tok in tokens:
        digest = hashlib.sha256(tok.encode("utf-8")).digest()
        for i in range(0, len(digest), 4):
            chunk = int.from_bytes(digest[i : i + 4], "big")
            idx = chunk % dim
            sign = 1.0 if (chunk & 1) == 0 else -1.0
            vec[idx] += sign
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / norm for v in vec]


def get_embedding(text: str, allow_offline_fallback: bool = True) -> List[float]:
    """
    Generates a 3072-dimensional semantic embedding via Gemini (`gemini-embedding-001`).
    Falls back to deterministic local vector only when allowed and offline.
    """
    client = _get_gemini_client()
    if client:
        try:
            result = client.models.embed_content(
                model=settings.EMBEDDING_MODEL,
                contents=text,
            )
            return list(result.embeddings[0].values)
        except Exception as exc:
            logger.warning("Gemini embedding call failed (%s)", exc)
            if not allow_offline_fallback:
                raise
    elif not allow_offline_fallback:
        raise ValueError("GEMINI_API_KEY is missing from .env")

    return deterministic_fallback_embedding(text, settings.EMBEDDING_DIM)


def get_embeddings_batch(
    texts: List[str],
    allow_offline_fallback: bool = True,
    batch_size: int = 80,
) -> List[List[float]]:
    """
    Batches embeddings (up to 80 texts per Gemini request) for fast startup seeding
    of 200+ pharmacy formulations and 200+ foods.
    """
    if not texts:
        return []

    client = _get_gemini_client()
    if client:
        all_vecs: List[List[float]] = []
        try:
            for start in range(0, len(texts), batch_size):
                chunk = texts[start : start + batch_size]
                res = client.models.embed_content(
                    model=settings.EMBEDDING_MODEL,
                    contents=chunk,
                )
                all_vecs.extend(list(emb.values) for emb in res.embeddings)
            if len(all_vecs) == len(texts):
                return all_vecs
        except Exception as exc:
            logger.warning("Gemini batch embedding failed (%s), using fallback", exc)
            if not allow_offline_fallback:
                raise
    elif not allow_offline_fallback:
        raise ValueError("GEMINI_API_KEY is missing from .env")

    return [deterministic_fallback_embedding(t, settings.EMBEDDING_DIM) for t in texts]


def _call_gemini(system_prompt: str, user_message: str, temperature: float) -> str:
    client = _get_gemini_client()
    if not client:
        raise RuntimeError("GEMINI_API_KEY not configured")
    response = client.models.generate_content(
        model=settings.GEMINI_MODEL,
        contents=user_message,
        config=genai_types.GenerateContentConfig(
            system_instruction=system_prompt,
            temperature=temperature,
        ),
    )
    if not response or not response.text:
        raise RuntimeError("Empty response from Gemini")
    return response.text


def _call_groq(system_prompt: str, user_message: str, temperature: float) -> str:
    if not settings.GROQ_API_KEY:
        raise RuntimeError("GROQ_API_KEY not configured")
    from groq import Groq

    client = Groq(api_key=settings.GROQ_API_KEY)
    completion = client.chat.completions.create(
        model=settings.GROQ_MODEL,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_message},
        ],
        temperature=temperature,
    )
    return completion.choices[0].message.content


def _call_openai(system_prompt: str, user_message: str, temperature: float) -> str:
    if not settings.OPENAI_API_KEY:
        raise RuntimeError("OPENAI_API_KEY not configured")
    from openai import OpenAI

    client = OpenAI(api_key=settings.OPENAI_API_KEY)
    completion = client.chat.completions.create(
        model=settings.OPENAI_MODEL,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_message},
        ],
        temperature=temperature,
    )
    return completion.choices[0].message.content


def generate_chat_completion(
    system_prompt: str,
    user_message: str,
    temperature: float = 0.2,
) -> Tuple[str, str, float]:
    """
    Executes multi-model LLM generation with automatic provider fallback.
    Returns (response_text, model_used, latency_ms).
    """
    providers = [
        (settings.GEMINI_MODEL, _call_gemini),
        (settings.GROQ_MODEL, _call_groq),
        (settings.OPENAI_MODEL, _call_openai),
    ]

    errors = []
    for model_name, fn in providers:
        start = time.perf_counter()
        try:
            text = fn(system_prompt, user_message, temperature)
            latency_ms = round((time.perf_counter() - start) * 1000, 2)
            return text, model_name, latency_ms
        except Exception as exc:
            logger.warning("Provider %s failed: %s", model_name, exc)
            errors.append(f"{model_name}: {exc}")

    logger.error("All LLM providers failed: %s", " | ".join(errors))
    raise RuntimeError("Assistant temporarily unavailable. Please try again in a moment.")


def analyze_image_with_vision(
    image_bytes: bytes,
    mime_type: str,
    prompt: str,
) -> Tuple[str, str]:
    """
    Analyzes a clinical lab report image/PDF using Gemini multimodal vision.
    Returns (raw_text, model_used).
    """
    client = _get_gemini_client()
    if not client:
        raise RuntimeError("GEMINI_API_KEY is required for vision lab report OCR")
    response = client.models.generate_content(
        model=settings.GEMINI_MODEL,
        contents=[
            genai_types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
            prompt,
        ],
        config=genai_types.GenerateContentConfig(temperature=0.1),
    )
    return response.text, settings.GEMINI_MODEL
