"""Voxorix FastAPI AI Inference & Evaluation Service."""

from __future__ import annotations

import logging
import os
import re
import time
import uuid
from io import BytesIO
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field

from providers.auth import generate_token, hash_password, hash_token, verify_password
from providers.database import NeonDatabase
from providers.evaluator import evaluate_locally
from providers.nvidia_nim import NvidiaNimClient
from providers.riva_adapter import RivaPipelineAdapter
from providers.tinyasr_adapter import TinyAsrAdapter
from providers.tts_adapter import NeuralTtsAdapter

load_dotenv()

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("voxorix.api")

app = FastAPI(
    title="Voxorix AI Inference Engine",
    version="1.0.0",
    description="Real-time multimodal interview scoring, coaching, and NVIDIA NIM/Riva orchestration API.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def log_requests(request, call_next):
    started = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = round((time.perf_counter() - started) * 1000, 1)
    logger.info("%s %s -> %s (%sms)", request.method, request.url.path, response.status_code, elapsed_ms)
    return response

nim_client = NvidiaNimClient()
riva_adapter = RivaPipelineAdapter()
tinyasr_adapter = TinyAsrAdapter()
tts_adapter = NeuralTtsAdapter()
db = NeonDatabase()
if db.is_configured:
    db.init_schema()

# Lightweight in-memory session store for demo/prototype runs
SESSIONS: dict[str, dict[str, Any]] = {}
METRICS = {
    "evaluations_total": 0,
    "sessions_created": 0,
    "nim_evaluations": 0,
    "local_evaluations": 0,
    "started_at": time.time(),
}

QUESTION_BANKS: dict[str, list[str]] = {
    "Software Engineer": [
        "Give me a concise overview of your engineering background and the systems you're proudest of shipping.",
        "Walk me through the hardest production incident or debugging challenge you personally led.",
        "Describe a major architectural tradeoff you made between velocity, reliability, and cost.",
        "How do you design an AI-backed service to stay responsive under unpredictable latency spikes?",
        "Tell me about a time you influenced an engineering decision without direct authority.",
    ],
    "Product Manager": [
        "Walk me through your background and the product outcomes that best define your impact.",
        "Tell me about a time you killed or deprioritized a feature stakeholders strongly wanted.",
        "How do you decide what success metrics matter most when launching an AI workflow?",
        "Describe a launch that missed expectations and how you adjusted course.",
        "How do you balance customer pain points with long-term platform strategy?",
    ],
    "Founder / Pitch": [
        "Give me your 60-second pitch: what problem are you solving, for whom, and why now?",
        "What is your deepest technical moat that prevents incumbents from copying you in six months?",
        "Walk me through your unit economics, inference cost curve, and path to gross margin.",
        "What early signal proves customers genuinely want this—not just curiosity?",
        "How will you turn your first 10 design partners into repeatable enterprise revenue?",
    ],
    "Data / ML Engineer": [
        "Summarize your background across model training, evaluation pipelines, and production inference.",
        "How do you evaluate an LLM or multimodal pipeline before putting it in front of real users?",
        "Describe a bottleneck you solved in GPU utilization, batching, or token latency.",
        "Tell me about a time offline metrics improved while real-world user quality regressed.",
        "How do you choose between fine-tuning, RAG, and prompt orchestration for a product problem?",
    ],
    "Sales & GTM": [
        "Give me a brief overview of your background and the deals you're most proud of closing.",
        "Walk me through how you handled a skeptical technical buyer pushing back on ROI.",
        "Tell me about a high-value deal that stalled and what you did to re-open momentum.",
        "How do you qualify enterprise opportunities so you don't burn cycles?",
        "Describe a time you recovered after missing quota and what system you changed.",
    ],
}

PERSONA_ORDER = {
    "supportive": ["maya", "amina", "jonas"],
    "challenging": ["jonas", "amina", "maya"],
    "balanced": ["maya", "jonas", "amina"],
}


class CreateSessionRequest(BaseModel):
    role_title: str = "Software Engineer"
    track: str = "job"
    difficulty: str = "Realistic"
    length: str = "standard"
    style: str = "Balanced"
    mode: str = "SINGLE"
    company_name: str = ""
    context: str = ""


class EvaluateRequest(BaseModel):
    session_id: str = ""
    question_id: int = 1
    question_text: str
    transcript: str
    role_title: str = "Software Engineer"
    track: str = "job"
    company_name: str = ""
    context: str = ""
    delivery: dict[str, Any] | None = None


class RegisterRequest(BaseModel):
    email: str
    password: str
    name: str = ""


class LoginRequest(BaseModel):
    email: str
    password: str


EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


TRACK_BANKS: dict[str, list[str]] = {
    "pitch": [
        "Give me your 60-second pitch: what painful problem are you solving, for whom, and why now?",
        "What is your deepest defensible moat that prevents incumbents from copying you in six months?",
        "Walk me through your unit economics, gross margin path, and customer acquisition payback.",
        "What hard evidence proves customers will pay repeatedly—not just run a pilot?",
        "How do you turn your first 10 design partners into repeatable annual contracts?",
    ],
    "sales_enablement": [
        "Give me your 45-second executive value pitch for a skeptical VP of Engineering.",
        "Your prospect says: 'We already have an internal tool and no budget.' How do you respond right now?",
        "Walk me through a stalled enterprise deal you re-opened and the exact lever that moved it.",
        "How do you handle a security or procurement objection without discounting?",
        "A champion goes dark two weeks before quarter-end. What is your next move?",
    ],
}


def _generate_questions(req: CreateSessionRequest) -> list[dict[str, Any]]:
    bank = TRACK_BANKS.get(req.track) or QUESTION_BANKS.get(req.role_title)
    if not bank:
        bank = [
            f"Give me a concise overview of your background for {req.role_title}.",
            f"Walk me through a high-impact outcome that demonstrates readiness for {req.role_title}.",
            "Describe a difficult tradeoff or conflict you navigated in your recent work.",
            "How do you prioritize competing high-stakes deliverables when resources are tight?",
            f"What excites you most about applying your skills to {req.company_name or req.role_title}?",
        ]
    elif req.company_name and req.track not in TRACK_BANKS:
        bank = [
            *bank[:-1],
            f"Why is {req.company_name} the right place for your next chapter as a {req.role_title}?",
        ]

    count = 3 if req.length == "quick" else 5
    style_key = req.style.lower()
    panel = PERSONA_ORDER.get(style_key, PERSONA_ORDER["balanced"])

    questions = []
    for i, text in enumerate(bank[:count]):
        questions.append({
            "id": i + 1,
            "text": text,
            "role": req.role_title,
            "interviewerId": panel[i % len(panel)] if req.mode.upper() == "PANEL" else panel[0],
            "type": "introduction" if i == 0 else ("technical" if req.track == "pitch" else "behavioral"),
        })
    return questions


@app.get("/healthz")
async def healthz() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "voxorix-inference-py",
        "version": "1.0.0",
        "uptime_sec": round(time.time() - METRICS["started_at"], 1),
        "nvidia_nim": nim_client.status(),
        "tinyasr": tinyasr_adapter.status(),
        "tts": tts_adapter.status(),
        "database": db.status(),
        "auth": {"enabled": db.is_configured},
        "pipeline": riva_adapter.capabilities(),
    }


@app.get("/api/v1/models")
async def list_models() -> dict[str, Any]:
    return {
        "active_llm": nim_client.status(),
        "pipeline": riva_adapter.capabilities(),
        "recommended_nvidia_stack": [
            {
                "layer": "LLM Evaluation & Follow-ups",
                "component": "NVIDIA NIM (Llama 3.3 70B / TensorRT-LLM)",
                "env_var": "NVIDIA_API_KEY",
                "active": nim_client.is_configured,
            },
            {
                "layer": "Streaming ASR & Neural TTS",
                "component": "NVIDIA Riva (Parakeet ASR + Magpie TTS)",
                "env_var": "NVIDIA_RIVA_URI",
                "active": bool(riva_adapter.riva_uri),
            },
            {
                "layer": "Expressive Avatar Rendering",
                "component": "NVIDIA Audio2Face / ACE",
                "env_var": "NVIDIA_A2F_URI",
                "active": bool(riva_adapter.a2f_uri),
            },
            {
                "layer": "Rubric Fine-Tuning",
                "component": "NVIDIA NeMo Curator + Customizer",
                "env_var": "NEMO_REGISTRY_URI",
                "active": False,
            },
        ],
    }


@app.get("/api/v1/telemetry")
async def telemetry() -> dict[str, Any]:
    return {
        **METRICS,
        "active_sessions": len(SESSIONS),
        "service": "voxorix-inference-py",
        "environment": os.getenv("VOKARA_ENV", "local-dev"),
    }


def _public_user(user: dict[str, Any]) -> dict[str, Any]:
    return {"id": user["id"], "email": user["email"], "name": user.get("name", "")}


def _optional_user(authorization: str | None) -> dict[str, Any] | None:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        return None
    return db.get_user_by_token_hash(hash_token(token))


def _require_user(authorization: str | None) -> dict[str, Any]:
    user = _optional_user(authorization)
    if not user:
        raise HTTPException(status_code=401, detail="Sign in required")
    return user


def _issue_token(user_id: int) -> str:
    token = generate_token()
    if not db.create_auth_token(user_id, hash_token(token)):
        raise HTTPException(status_code=503, detail="Account storage is temporarily unavailable")
    return token


@app.post("/api/v1/auth/register")
async def register(req: RegisterRequest) -> dict[str, Any]:
    email = req.email.strip().lower()
    name = req.name.strip()[:80]
    if not EMAIL_RE.match(email):
        raise HTTPException(status_code=422, detail="Enter a valid email address")
    if len(req.password) < 8 or len(req.password) > 128:
        raise HTTPException(status_code=422, detail="Password must be between 8 and 128 characters")
    if not db.is_configured:
        raise HTTPException(status_code=503, detail="Account storage is not configured")
    if db.get_user_by_email(email):
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    user = db.create_user(email, name, hash_password(req.password))
    if not user:
        raise HTTPException(status_code=503, detail="Could not create account; please try again")
    token = _issue_token(user["id"])
    logger.info("auth register user_id=%s", user["id"])
    return {"token": token, "user": _public_user(user)}


@app.post("/api/v1/auth/login")
async def login(req: LoginRequest) -> dict[str, Any]:
    email = req.email.strip().lower()
    user = db.get_user_by_email(email) if db.is_configured else None
    if not user or not verify_password(req.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = _issue_token(user["id"])
    logger.info("auth login user_id=%s", user["id"])
    return {"token": token, "user": _public_user(user)}


@app.get("/api/v1/auth/me")
async def me(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    user = _require_user(authorization)
    return {"user": _public_user(user)}


@app.post("/api/v1/auth/logout")
async def logout(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        if token:
            db.delete_auth_token(hash_token(token))
    return {"ok": True}


@app.post("/api/v1/sessions")
async def create_session(
    req: CreateSessionRequest,
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    user = _optional_user(authorization)
    session_id = f"vk-{uuid.uuid4().hex[:10]}"
    questions = _generate_questions(req)

    # Upgrade to custom NIM-generated questions when the user supplies context or a target company
    count = 3 if req.length == "quick" else 5
    if req.context.strip() or req.company_name.strip():
        custom_qs = await nim_client.generate_questions(
            role_title=req.role_title,
            track=req.track,
            difficulty=req.difficulty,
            count=count,
            company_name=req.company_name,
            context=req.context,
        )
        if custom_qs:
            panel = PERSONA_ORDER.get(req.style.lower(), PERSONA_ORDER["balanced"])
            questions = [
                {
                    "id": i + 1,
                    "text": text,
                    "role": req.role_title,
                    "interviewerId": panel[i % len(panel)] if req.mode.upper() == "PANEL" else panel[0],
                    "type": "introduction" if i == 0 else ("technical" if req.track == "pitch" else "behavioral"),
                }
                for i, text in enumerate(custom_qs)
            ]

    session = {
        "session_id": session_id,
        "role_title": req.role_title,
        "track": req.track,
        "difficulty": req.difficulty,
        "mode": req.mode,
        "style": req.style,
        "company_name": req.company_name,
        "questions": questions,
        "personalized": bool(req.context.strip() or req.company_name.strip()),
        "created_at": time.time(),
    }
    SESSIONS[session_id] = session
    METRICS["sessions_created"] += 1
    db.save_session(session, user_id=user["id"] if user else None)
    return session


@app.get("/api/v1/sessions")
async def list_sessions(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    user = _require_user(authorization)
    return {"sessions": db.list_user_sessions(user["id"]), "source": "neon_postgres"}


@app.get("/api/v1/sessions/{session_id}")
async def get_session(session_id: str, authorization: str | None = Header(default=None)) -> dict[str, Any]:
    user = _require_user(authorization)
    detail = db.get_session_detail(session_id, user["id"])
    if not detail:
        raise HTTPException(status_code=404, detail="Session not found")
    return detail


class TtsRequest(BaseModel):
    text: str
    interviewer_id: str = "maya"


@app.post("/api/v1/tts")
async def synthesize_tts(req: TtsRequest) -> Response:
    """Generate natural gender-matched persona voice audio (MP3)."""
    audio = await tts_adapter.synthesize_mp3(req.text, interviewer_id=req.interviewer_id)
    if not audio:
        return Response(status_code=503, content=b"", media_type="audio/mpeg")
    return Response(content=audio, media_type="audio/mpeg")


@app.post("/api/v1/extract-context")
async def extract_context(file: UploadFile = File(...)) -> dict[str, Any]:
    """Extract plain text from a resume, JD, pitch deck, or notes file."""
    raw = await file.read()
    if len(raw) > 8 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="File is larger than 8 MB")
    filename = file.filename or "upload"
    lower = filename.lower()
    text = ""
    try:
        if lower.endswith(".pdf"):
            from pypdf import PdfReader

            reader = PdfReader(BytesIO(raw))
            text = "\n".join((page.extract_text() or "") for page in reader.pages[:20])
        elif lower.endswith(".docx"):
            from docx import Document

            document = Document(BytesIO(raw))
            parts = [paragraph.text for paragraph in document.paragraphs]
            for table in document.tables:
                for row in table.rows:
                    parts.append(" | ".join(cell.text for cell in row.cells))
            text = "\n".join(parts)
        elif lower.endswith((".txt", ".md", ".csv", ".json")):
            text = raw.decode("utf-8", errors="ignore")
        else:
            raise HTTPException(status_code=415, detail="Supported files: PDF, DOCX, TXT, MD, CSV, JSON")
    except HTTPException:
        raise
    except Exception:
        logger.exception("context extraction failed filename=%s", filename)
        raise HTTPException(status_code=422, detail="Could not read that file. Paste the key text instead.")

    clean = re.sub(r"[ \t]+", " ", text).strip()
    return {
        "filename": filename,
        "text": clean[:6000],
        "chars": len(clean),
        "truncated": len(clean) > 6000,
    }


@app.post("/api/v1/transcribe")
async def transcribe(
    file: UploadFile = File(...),
    language: str = Form(default="en"),
) -> dict[str, Any]:
    """Transcribe uploaded audio using Telegram TinyASR (CPU INT4 Zipformer)."""
    audio_bytes = await file.read()
    filename = file.filename or "audio.webm"
    suffix = os.path.splitext(filename)[1] or ".webm"
    result = tinyasr_adapter.transcribe_bytes(audio_bytes, suffix=suffix, language=language)
    if result is None:
        return {
            "text": "",
            "provider": "unavailable",
            "fallback": "browser_web_speech",
            "message": "TinyASR is not installed on this runtime. Install `tinyasr` on Python 3.11/3.12 (Linux) or use browser Web Speech API.",
        }
    return result


@app.post("/api/v1/evaluate")
async def evaluate(req: EvaluateRequest) -> dict[str, Any]:
    started = time.perf_counter()
    nim_result = await nim_client.evaluate_answer(
        question=req.question_text,
        transcript=req.transcript,
        role_title=req.role_title,
        track=req.track,
        company_name=req.company_name,
        context=req.context,
    )

    if nim_result:
        METRICS["nim_evaluations"] += 1
        meta = nim_result.pop("_meta", {"provider": "nvidia_nim", "model": nim_client.model})
        result = nim_result
        result.setdefault("retry_required", result.get("overall", 0) == 0)
    else:
        METRICS["local_evaluations"] += 1
        result = evaluate_locally(req.question_text, req.transcript, req.role_title)
        meta = {
            "provider": "local_deterministic",
            "model": "voxorix-star-rubric-v1",
            "latency_ms": round((time.perf_counter() - started) * 1000, 1),
        }

    METRICS["evaluations_total"] += 1
    response = {
        "session_id": req.session_id,
        "question_id": req.question_id,
        "question_text": req.question_text,
        "transcript": req.transcript,
        "score": result.get("overall", 0),
        "dimensions": {
            "clarity": result.get("clarity", 0),
            "relevance": result.get("relevance", 0),
            "structure": result.get("structure", 0),
            "evidence": result.get("evidence", 0),
            "conciseness": result.get("conciseness", 0),
        },
        "feedback": result.get("feedback", ""),
        "improved_answer": result.get("improved_answer", ""),
        "coaching_breakdown": result.get("coaching_breakdown", {}),
        "coaching_message": result.get("coaching_message", ""),
        "follow_up_question": result.get("follow_up_question", ""),
        "retry_required": bool(result.get("retry_required", False)),
        "delivery": req.delivery,
        "inference_meta": meta,
    }
    db.save_evaluation(response)
    return response
