"""Voxorix FastAPI AI Inference & Evaluation Service."""

from __future__ import annotations

import json
import logging
import os
import re
import time
import uuid
from io import BytesIO
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field

from providers.auth import generate_token, hash_password, hash_token, verify_password
from providers.billing import ACTIVE_SUBSCRIPTION_STATUSES, StripeBilling, subscription_snapshot
from providers.database import NeonDatabase
from providers.email_delivery import EmailDelivery
from providers.evaluator import evaluate_locally, finalize_evaluation, is_substantive_answer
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

# Sentry: on when SENTRY_DSN is set (empty in dev, filled on Render).
_sentry_dsn = os.getenv("SENTRY_DSN", "").strip()
if _sentry_dsn:
    try:
        import sentry_sdk
        from sentry_sdk.integrations.fastapi import FastApiIntegration

        sentry_sdk.init(
            dsn=_sentry_dsn,
            environment=os.getenv("VOKARA_ENV", "development"),
            release=os.getenv("VOKARA_RELEASE") or None,
            # Keep traces modest on the free plan (5M spans/month).
            traces_sample_rate=float(os.getenv("SENTRY_TRACES_SAMPLE_RATE", "0.1")),
            send_default_pii=False,
            integrations=[FastApiIntegration()],
        )
        logger.info("Sentry enabled")
    except Exception as exc:  # noqa: BLE001
        logger.warning("Sentry init failed: %s", exc)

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
billing = StripeBilling()
email_sender = EmailDelivery()
db = NeonDatabase()
if db.is_configured:
    db.init_schema()

# Admins get Pro-equivalent access without a Stripe subscription. Paying
# subscribers are not admins; this list is the operator allowlist. Set
# VOXORIX_ADMIN_EMAILS to a comma-separated list to add or override.
_ADMIN_EMAILS_DEFAULT = frozenset({"gbengaoluwadahunsicodes@gmail.com"})
_ADMIN_EMAILS_ENV = {
    e.strip().lower()
    for e in os.environ.get("VOXORIX_ADMIN_EMAILS", "").split(",")
    if e.strip()
}
ADMIN_EMAILS = frozenset(_ADMIN_EMAILS_DEFAULT | _ADMIN_EMAILS_ENV)


@app.on_event("startup")
async def _warm_neutts() -> None:
    """Load NeuTTS Mini 1 and prime each persona so the first real request is fast.

    The library's warmup() handles generic JIT cost, but each per-voice infer()
    still has one-off allocation the first time it's used. We synthesize a tiny
    throwaway clip for every persona at startup so the user's first "Enter room"
    doesn't pay that cost on the critical path.
    """
    neutts = getattr(tts_adapter, "_neutts", None)
    if neutts is None or not neutts.is_configured:
        return
    import asyncio

    async def _load_and_prime() -> None:
        loaded = await asyncio.to_thread(neutts.ensure_loaded)
        if not loaded:
            return
        for persona in sorted(getattr(neutts, "_loaded_voices", ())):
            try:
                await asyncio.to_thread(neutts._synthesize_wav, "Ready.", persona)
            except Exception:
                logger.exception("NeuTTS persona prime failed for %s", persona)

    asyncio.create_task(_load_and_prime())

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
    "supportive": ["maya", "sophia", "jonas"],
    "challenging": ["jonas", "sophia", "maya"],
    "balanced": ["maya", "jonas", "sophia"],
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


class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    token: str
    password: str


class MagicLinkRequest(BaseModel):
    email: str


class AuthTokenRequest(BaseModel):
    token: str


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
        "auth": {"enabled": db.is_configured, "email": email_sender.status()},
        "billing": billing.status(),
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
    return {
        "id": user["id"],
        "email": user["email"],
        "name": user.get("name", ""),
        "email_verified": bool(user.get("email_verified", True)),
    }


def _optional_user(authorization: str | None) -> dict[str, Any] | None:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        return None
    user = db.get_user_by_token_hash(hash_token(token))
    if user and not user.get("email_verified") and _is_admin(user):
        if db.mark_email_verified(int(user["id"])):
            user["email_verified"] = True
    return user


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


def _create_action_token(user_id: int, purpose: str, expires_minutes: int) -> str | None:
    token = generate_token()
    if not db.create_action_token(user_id, hash_token(token), purpose, expires_minutes):
        return None
    return token


def _email_delivery_available() -> bool:
    return email_sender.is_configured or email_sender.expose_dev_links


async def _send_verification_email(user: dict[str, Any]) -> tuple[bool, str | None]:
    token = _create_action_token(user["id"], "verify_email", 24 * 60)
    if not token:
        return False, None
    link = email_sender.build_link("/verify-email", token)
    sent = False
    if email_sender.is_configured:
        sent = await email_sender.send_verification(user["email"], user.get("name", ""), link)
    dev_link = link if email_sender.expose_dev_links else None
    return sent, dev_link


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
    is_admin_signup = email in ADMIN_EMAILS
    user = db.create_user(email, name, hash_password(req.password), email_verified=is_admin_signup)
    if not user:
        raise HTTPException(status_code=503, detail="Could not create account; please try again")
    token = _issue_token(user["id"])
    if is_admin_signup:
        verification_sent, dev_link = True, None
    else:
        verification_sent, dev_link = await _send_verification_email(user)
    logger.info(
        "auth register user_id=%s admin=%s verification_sent=%s",
        user["id"], is_admin_signup, verification_sent,
    )
    response: dict[str, Any] = {
        "token": token,
        "user": _public_user(user),
        "verification_sent": verification_sent,
    }
    if dev_link:
        response["dev_link"] = dev_link
    return response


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


class DeleteAccountRequest(BaseModel):
    password: str
    confirm: str = Field(
        default="",
        description="Must be the literal string 'DELETE' to confirm intent.",
    )


@app.post("/api/v1/auth/delete-account")
async def delete_account(
    req: DeleteAccountRequest,
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    """Cancel the user's Stripe subscription and hard-delete all their data (UK GDPR Art. 17)."""
    user = _require_user(authorization)
    if req.confirm.strip() != "DELETE":
        raise HTTPException(
            status_code=400,
            detail='Type "DELETE" in the confirm field to proceed.',
        )
    if not verify_password(req.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Password is incorrect")
    user_id = int(user["id"])
    # Cancel any active Stripe subscription first; don't block on failure, we still delete locally.
    if billing.is_configured:
        snapshot = db.get_billing(user_id)
        sub_id = (snapshot or {}).get("stripe_subscription_id")
        if sub_id:
            ok = billing.cancel_subscription_now(sub_id)
            if not ok:
                logger.warning(
                    "stripe cancel on account delete failed user_id=%s sub=%s",
                    user_id,
                    sub_id,
                )
    deleted = db.delete_user_and_data(user_id)
    if not deleted:
        raise HTTPException(status_code=500, detail="Account deletion failed. Please try again.")
    logger.info("auth account deleted user_id=%s", user_id)
    return {"ok": True}


@app.get("/api/v1/auth/export-data")
async def export_data(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    """Return the authenticated user's data as JSON (UK GDPR Art. 20 / data portability)."""
    user = _require_user(authorization)
    payload = db.export_user_data(int(user["id"]))
    if payload is None:
        raise HTTPException(status_code=503, detail="Data export is not available right now.")
    return payload


@app.post("/api/v1/auth/verify-email")
async def verify_email(req: AuthTokenRequest) -> dict[str, Any]:
    token_value = req.token.strip()
    if not token_value:
        raise HTTPException(status_code=400, detail="Verification token is required")
    user_id = db.consume_action_token(hash_token(token_value), "verify_email")
    if not user_id:
        raise HTTPException(status_code=400, detail="This verification link is invalid or has expired")
    db.mark_email_verified(user_id)
    user = db.get_user_by_id(user_id)
    if not user:
        raise HTTPException(status_code=400, detail="This verification link is invalid or has expired")
    token = _issue_token(user_id)
    logger.info("auth email verified user_id=%s", user_id)
    return {"token": token, "user": _public_user(user)}


@app.post("/api/v1/auth/resend-verification")
async def resend_verification(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    user = _require_user(authorization)
    if user.get("email_verified"):
        return {"ok": True, "already_verified": True, "message": "Your email is already verified."}
    if not db.is_configured:
        raise HTTPException(status_code=503, detail="Account storage is not configured")
    if not _email_delivery_available():
        raise HTTPException(status_code=503, detail="Email delivery is not configured on this deployment")
    sent, dev_link = await _send_verification_email(user)
    if not sent and not dev_link:
        raise HTTPException(status_code=503, detail="Could not send verification email. Please try again.")
    response: dict[str, Any] = {
        "ok": True,
        "verification_sent": sent,
        "message": "Verification email sent." if sent else "Verification link generated.",
    }
    if dev_link:
        response["dev_link"] = dev_link
    return response


@app.post("/api/v1/auth/forgot-password")
async def forgot_password(req: ForgotPasswordRequest) -> dict[str, Any]:
    email = req.email.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(status_code=422, detail="Enter a valid email address")
    if not db.is_configured:
        raise HTTPException(status_code=503, detail="Account storage is not configured")
    if not _email_delivery_available():
        raise HTTPException(status_code=503, detail="Email delivery is not configured on this deployment")
    response: dict[str, Any] = {
        "ok": True,
        "message": "If an account exists for that email, a password reset link has been sent.",
    }
    user = db.get_user_by_email(email)
    if user:
        token = _create_action_token(user["id"], "password_reset", 30)
        if token:
            link = email_sender.build_link("/reset-password", token)
            sent = False
            if email_sender.is_configured:
                sent = await email_sender.send_password_reset(user["email"], user.get("name", ""), link)
            logger.info("auth password reset requested user_id=%s sent=%s", user["id"], sent)
            if email_sender.expose_dev_links:
                response["dev_link"] = link
    return response


@app.post("/api/v1/auth/reset-password")
async def reset_password(req: ResetPasswordRequest) -> dict[str, Any]:
    token_value = req.token.strip()
    if not token_value:
        raise HTTPException(status_code=400, detail="Reset token is required")
    if len(req.password) < 8 or len(req.password) > 128:
        raise HTTPException(status_code=422, detail="Password must be between 8 and 128 characters")
    user_id = db.consume_action_token(hash_token(token_value), "password_reset")
    if not user_id:
        raise HTTPException(status_code=400, detail="This reset link is invalid or has expired")
    if not db.update_user_password(user_id, hash_password(req.password)):
        raise HTTPException(status_code=503, detail="Could not update password; please try again")
    logger.info("auth password reset completed user_id=%s", user_id)
    return {"ok": True, "message": "Your password has been updated. You can now sign in."}


@app.post("/api/v1/auth/magic-link")
async def request_magic_link(req: MagicLinkRequest) -> dict[str, Any]:
    email = req.email.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(status_code=422, detail="Enter a valid email address")
    if not db.is_configured:
        raise HTTPException(status_code=503, detail="Account storage is not configured")
    if not _email_delivery_available():
        raise HTTPException(status_code=503, detail="Email delivery is not configured on this deployment")
    response: dict[str, Any] = {
        "ok": True,
        "message": "If that email can sign in, a magic link has been sent.",
    }
    user = db.get_user_by_email(email)
    if not user:
        created = db.create_user(email, "", hash_password(generate_token()), email_verified=False)
        user = created or db.get_user_by_email(email)
    if user:
        token = _create_action_token(user["id"], "magic_link", 15)
        if token:
            link = email_sender.build_link("/magic-link", token)
            sent = False
            if email_sender.is_configured:
                sent = await email_sender.send_magic_link(user["email"], user.get("name", ""), link)
            logger.info("auth magic link requested user_id=%s sent=%s", user["id"], sent)
            if email_sender.expose_dev_links:
                response["dev_link"] = link
    return response


@app.post("/api/v1/auth/magic-link/verify")
async def verify_magic_link(req: AuthTokenRequest) -> dict[str, Any]:
    token_value = req.token.strip()
    if not token_value:
        raise HTTPException(status_code=400, detail="Magic link token is required")
    user_id = db.consume_action_token(hash_token(token_value), "magic_link")
    if not user_id:
        raise HTTPException(status_code=400, detail="This sign-in link is invalid or has expired")
    db.mark_email_verified(user_id)
    user = db.get_user_by_id(user_id)
    if not user:
        raise HTTPException(status_code=400, detail="This sign-in link is invalid or has expired")
    token = _issue_token(user_id)
    logger.info("auth magic link verified user_id=%s", user_id)
    return {"token": token, "user": _public_user(user)}


def _coerce_user_id(value: Any) -> int | None:
    try:
        if value is None or value == "":
            return None
        return int(value)
    except (TypeError, ValueError):
        return None


def _stripe_ref(value: Any) -> str | None:
    if isinstance(value, dict):
        value = value.get("id")
    if value is None or value == "":
        return None
    return str(value)


def _lookup_billing_user_id(
    *,
    metadata_user_id: Any = None,
    customer_id: str | None = None,
    subscription_id: str | None = None,
) -> int | None:
    user_id = _coerce_user_id(metadata_user_id)
    if user_id or not db.is_configured:
        return user_id
    if customer_id:
        record = db.get_billing_by_customer_id(customer_id)
        if record:
            return int(record["user_id"])
    if subscription_id:
        record = db.get_billing_by_subscription_id(subscription_id)
        if record:
            return int(record["user_id"])
    return None


def _is_pro_record(record: dict[str, Any] | None) -> bool:
    return bool(record and record.get("status") in ACTIVE_SUBSCRIPTION_STATUSES)


def _is_admin(user: dict[str, Any] | None) -> bool:
    if not user:
        return False
    email = (user.get("email") or "").strip().lower()
    return bool(email) and email in ADMIN_EMAILS


def _has_pro_access(user: dict[str, Any] | None, record: dict[str, Any] | None) -> bool:
    return _is_pro_record(record) or _is_admin(user)


@app.get("/api/v1/billing/status")
async def billing_status(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    user = _optional_user(authorization)
    record = db.get_billing(user["id"]) if user and db.is_configured else None
    is_admin = _is_admin(user)
    is_pro = _is_pro_record(record)
    active = is_pro or is_admin
    return {
        **billing.status(),
        "authenticated": bool(user),
        "plan": "admin" if is_admin else ("pro" if is_pro else "free"),
        "active": active,
        "admin": is_admin,
        "status": "admin" if is_admin else (record.get("status") if record else "inactive"),
        "current_period_end": record.get("current_period_end") if record else None,
        "has_customer": bool(record and record.get("stripe_customer_id")),
    }


@app.post("/api/v1/billing/checkout")
async def billing_checkout(authorization: str | None = Header(default=None)) -> dict[str, str]:
    user = _require_user(authorization)
    if not billing.is_configured:
        raise HTTPException(status_code=503, detail="Billing is not configured on this deployment")
    record = db.get_billing(user["id"]) if db.is_configured else None
    try:
        url = billing.create_checkout_url(user, record.get("stripe_customer_id") if record else None)
    except Exception:
        logger.exception("Stripe checkout creation failed user_id=%s", user["id"])
        raise HTTPException(status_code=502, detail="Could not start checkout. Please try again.")
    logger.info("billing checkout user_id=%s", user["id"])
    return {"url": url}


@app.post("/api/v1/billing/portal")
async def billing_portal(authorization: str | None = Header(default=None)) -> dict[str, str]:
    user = _require_user(authorization)
    if not billing.is_configured:
        raise HTTPException(status_code=503, detail="Billing is not configured on this deployment")
    record = db.get_billing(user["id"]) if db.is_configured else None
    customer_id = record.get("stripe_customer_id") if record else None
    if not customer_id:
        raise HTTPException(status_code=400, detail="No billing profile yet. Start a Pro Pilot subscription first.")
    try:
        url = billing.create_portal_url(customer_id)
    except Exception:
        logger.exception("Stripe portal creation failed user_id=%s", user["id"])
        raise HTTPException(status_code=502, detail="Could not open the billing portal. Please try again.")
    return {"url": url}


def _process_stripe_event(event_type: str, obj: dict[str, Any]) -> None:
    if event_type == "checkout.session.completed":
        if obj.get("mode") != "subscription":
            return
        metadata = obj.get("metadata") if isinstance(obj.get("metadata"), dict) else {}
        customer_id = _stripe_ref(obj.get("customer"))
        subscription_id = _stripe_ref(obj.get("subscription"))
        user_id = _lookup_billing_user_id(
            metadata_user_id=metadata.get("user_id") or obj.get("client_reference_id"),
            customer_id=customer_id,
            subscription_id=subscription_id,
        )
        if not user_id:
            logger.warning("Stripe checkout completed without a matching user")
            return
        snapshot = billing.retrieve_subscription_snapshot(subscription_id) if subscription_id else None
        status = snapshot["status"] if snapshot else ("active" if obj.get("payment_status") == "paid" else "incomplete")
        saved = db.upsert_billing(
            user_id,
            customer_id=customer_id,
            subscription_id=subscription_id,
            status=status,
            price_id=(snapshot or {}).get("price_id") or billing.price_id,
            current_period_end=(snapshot or {}).get("current_period_end"),
        )
        logger.info("billing checkout completed user_id=%s status=%s saved=%s", user_id, status, saved)
        return

    if event_type in {
        "customer.subscription.created",
        "customer.subscription.updated",
        "customer.subscription.deleted",
    }:
        snapshot = subscription_snapshot(obj)
        user_id = _lookup_billing_user_id(
            metadata_user_id=snapshot.get("user_id"),
            customer_id=snapshot.get("customer_id"),
            subscription_id=snapshot.get("subscription_id"),
        )
        if not user_id:
            logger.warning("Stripe subscription event without a matching user type=%s", event_type)
            return
        status = "canceled" if event_type.endswith(".deleted") else snapshot["status"]
        saved = db.upsert_billing(
            user_id,
            customer_id=snapshot.get("customer_id"),
            subscription_id=snapshot.get("subscription_id"),
            status=status,
            price_id=snapshot.get("price_id"),
            current_period_end=snapshot.get("current_period_end"),
        )
        logger.info("billing subscription event user_id=%s status=%s saved=%s", user_id, status, saved)
        return

    if event_type in {"invoice.payment_failed", "invoice.payment_action_required"}:
        customer_id = _stripe_ref(obj.get("customer"))
        subscription_id = _stripe_ref(obj.get("subscription"))
        user_id = _lookup_billing_user_id(customer_id=customer_id, subscription_id=subscription_id)
        if not user_id:
            logger.warning("Stripe invoice event without a matching user type=%s", event_type)
            return
        snapshot = billing.retrieve_subscription_snapshot(subscription_id) if subscription_id else None
        status = (snapshot or {}).get("status") or "past_due"
        saved = db.upsert_billing(
            user_id,
            customer_id=customer_id,
            subscription_id=subscription_id,
            status=status,
            price_id=(snapshot or {}).get("price_id"),
            current_period_end=(snapshot or {}).get("current_period_end"),
        )
        logger.info("billing invoice event user_id=%s status=%s saved=%s", user_id, status, saved)


@app.post("/api/v1/billing/webhook")
async def billing_webhook(request: Request) -> dict[str, bool]:
    if not billing.is_webhook_configured:
        raise HTTPException(status_code=503, detail="Billing webhook is not configured")
    payload = await request.body()
    signature = request.headers.get("stripe-signature", "")
    try:
        billing.construct_event(payload, signature)
    except Exception:
        logger.warning("Stripe webhook signature verification failed")
        raise HTTPException(status_code=400, detail="Invalid webhook signature")
    try:
        event = json.loads(payload.decode("utf-8"))
        event_type = str(event.get("type", ""))
        data = event.get("data") if isinstance(event.get("data"), dict) else {}
        obj = data.get("object") if isinstance(data, dict) else {}
        if isinstance(obj, dict):
            _process_stripe_event(event_type, obj)
    except Exception:
        logger.exception("Stripe webhook processing failed")
        raise HTTPException(status_code=500, detail="Webhook processing failed")
    return {"received": True}


@app.post("/api/v1/sessions")
async def create_session(
    req: CreateSessionRequest,
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    user = _optional_user(authorization)
    # Free-tier limits: 2 sessions/week, Supportive-only questioning style,
    # 1-on-1 (not panel), 3-question quick rooms. Pro Pilot unlocks the rest.
    if billing.enforce and not _is_admin(user):
        if not user:
            raise HTTPException(
                status_code=401,
                detail="Sign in to start a session. Starter is free, 2 sessions a week.",
            )
        record = db.get_billing(user["id"]) if db.is_configured else None
        if not _is_pro_record(record):
            if req.style.lower() != "supportive":
                raise HTTPException(
                    status_code=402,
                    detail="Upgrade to Pro Pilot to use other questioning styles. "
                    "Free Starter plan is Supportive-only.",
                )
            if req.mode.upper() == "PANEL":
                raise HTTPException(
                    status_code=402,
                    detail="Upgrade to Pro Pilot for the 3-person panel. "
                    "Free Starter plan is 1-on-1.",
                )
            if (req.length or "").lower() not in ("quick", ""):
                raise HTTPException(
                    status_code=402,
                    detail="Upgrade to Pro Pilot for 5-question deep rooms. "
                    "Free Starter plan is 3-question quick rooms.",
                )
            if db.is_configured:
                used = db.count_user_sessions_this_week(int(user["id"]))
                if used >= 2:
                    raise HTTPException(
                        status_code=402,
                        detail="Free Starter plan is 2 sessions per week. "
                        "Your weekly limit resets at the start of next week. "
                        "Upgrade to Pro Pilot for unlimited sessions.",
                    )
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


@app.get("/api/v1/public/sessions/{session_id}")
async def get_public_session(session_id: str) -> dict[str, Any]:
    """Read-only shareable report endpoint."""
    detail = db.get_session_detail(session_id, user_id=None)
    if not detail:
        raise HTTPException(status_code=404, detail="Shared report not found")
    return detail


class TtsRequest(BaseModel):
    text: str
    interviewer_id: str = "maya"


@app.post("/api/v1/tts")
async def synthesize_tts(req: TtsRequest) -> Response:
    """Return persona voice audio as a WAV, synthesised on-device by NeuTTS Mini 1."""
    if not tts_adapter.is_available or not (req.text or "").strip():
        return Response(status_code=503, content=b"", media_type="audio/wav")
    audio, media_type = await tts_adapter.synthesize(
        req.text, interviewer_id=req.interviewer_id
    )
    if not audio:
        return Response(status_code=503, content=b"", media_type="audio/wav")
    return Response(content=audio, media_type=media_type)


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
    if not is_substantive_answer(req.transcript):
        nim_result = None
    else:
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
        result = finalize_evaluation(
            nim_result,
            req.question_text,
            req.transcript,
            req.role_title,
            req.track,
            req.company_name,
        )
    else:
        METRICS["local_evaluations"] += 1
        result = evaluate_locally(
            req.question_text,
            req.transcript,
            req.role_title,
            req.track,
            req.company_name,
        )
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


@app.post("/api/v1/evaluate/stream")
async def evaluate_stream(req: EvaluateRequest) -> StreamingResponse:
    """Stream real-time LLM evaluation progress and return the final structured score."""

    async def event_gen():
        started = time.perf_counter()

        def sse(payload: dict[str, Any]) -> str:
            return f"data: {json.dumps(payload)}\n\n"

        if not is_substantive_answer(req.transcript):
            result = evaluate_locally(
                req.question_text,
                req.transcript,
                req.role_title,
                req.track,
                req.company_name,
            )
            meta = {
                "provider": "local_deterministic",
                "model": "voxorix-star-rubric-v1",
                "latency_ms": round((time.perf_counter() - started) * 1000, 1),
            }
            METRICS["local_evaluations"] += 1
            METRICS["evaluations_total"] += 1
            final_resp = {
                "session_id": req.session_id,
                "question_id": req.question_id,
                "question_text": req.question_text,
                "transcript": req.transcript,
                "score": result.get("overall", 0),
                "dimensions": {
                    "clarity": 0,
                    "relevance": 0,
                    "structure": 0,
                    "evidence": 0,
                    "conciseness": 0,
                },
                "feedback": result.get("feedback", ""),
                "improved_answer": result.get("improved_answer", ""),
                "coaching_breakdown": result.get("coaching_breakdown", {}),
                "coaching_message": result.get("coaching_message", ""),
                "follow_up_question": result.get("follow_up_question", ""),
                "retry_required": True,
                "delivery": req.delivery,
                "inference_meta": meta,
            }
            db.save_evaluation(final_resp)
            yield sse({"event": "done", "evaluation": final_resp})
            return

        yield sse({"event": "status", "message": "Scoring response across 5 STAR dimensions..."})

        nim_result: dict[str, Any] | None = None
        token_chars = 0
        async for item in nim_client.stream_evaluate_answer(
            question=req.question_text,
            transcript=req.transcript,
            role_title=req.role_title,
            track=req.track,
            company_name=req.company_name,
            context=req.context,
        ):
            if item["type"] == "delta":
                token_chars += len(item["text"])
                if token_chars % 48 < len(item["text"]):
                    yield sse({"event": "status", "message": "Generating tailored coaching & follow-up..."})
            elif item["type"] == "result":
                nim_result = item["data"]

        if nim_result:
            METRICS["nim_evaluations"] += 1
            meta = nim_result.pop("_meta", {"provider": "nvidia_nim", "model": nim_client.model})
            result = finalize_evaluation(
                nim_result,
                req.question_text,
                req.transcript,
                req.role_title,
                req.track,
                req.company_name,
            )
        else:
            METRICS["local_evaluations"] += 1
            result = evaluate_locally(
                req.question_text,
                req.transcript,
                req.role_title,
                req.track,
                req.company_name,
            )
            meta = {
                "provider": "local_deterministic",
                "model": "voxorix-star-rubric-v1",
                "latency_ms": round((time.perf_counter() - started) * 1000, 1),
            }

        METRICS["evaluations_total"] += 1
        final_resp = {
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
        db.save_evaluation(final_resp)
        yield sse({"event": "done", "evaluation": final_resp})

    return StreamingResponse(event_gen(), media_type="text/event-stream")
