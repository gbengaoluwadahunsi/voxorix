"""NVIDIA NIM OpenAI-compatible inference client with graceful local fallback."""

from __future__ import annotations

import json
import logging
import os
import re
import time
from collections.abc import AsyncIterator
from typing import Any

import httpx

logger = logging.getLogger("voxorix.nim")

DEFAULT_NIM_BASE_URL = "https://integrate.api.nvidia.com/v1"
DEFAULT_NIM_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b"


def _evaluation_system_prompt() -> str:
    return (
        "You are Voxorix's executive interview evaluator for enterprise sales and investor-pitch rehearsals. "
        "Score the candidate's answer rigorously and consistently on five dimensions from 0 to 100:\n"
        "- clarity: easy to follow as spoken language; logical flow; low filler, repetition, or vagueness.\n"
        "- relevance: directly answers the exact question, audience, and track; uses briefing context when relevant.\n"
        "- structure: clear arc of context/stakes -> personal decision and action -> measurable result; STAR works but labels are not required.\n"
        "- evidence: concrete specifics, metrics (%, $, time, volume), scope, timeframe, and credible causal attribution.\n"
        "- conciseness: tight and complete; sufficient depth without rambling or throat-clearing.\n\n"
        "CALIBRATION ANCHORS: 90-96 exceptional (rare, specific, executive-ready); 78-89 strong; 65-77 competent; "
        "50-64 developing; below 50 weak. A typical decent answer lands around 60-72; do not inflate scores. "
        "Penalize generic claims, buzzwords, and 'we did it' stories with no personal ownership. Penalize missing "
        "evidence heavily even when the story is fluent. Weight the overall score approximately: clarity 20%, "
        "relevance 22%, structure 25%, evidence 23%, conciseness 10%.\n\n"
        "CRITICAL NON-ANSWER RULE: If the transcript is gibberish, nonsensical, a mic check, or lacks enough concrete "
        "content to evaluate, set every dimension and overall to 0.\n\n"
        "COACHING QUALITY RULES:\n"
        "1. feedback: 2-3 tight sentences. Name one real strength from the transcript, one precise gap (quote or "
        "reference the candidate's own claim), and one specific fix. No generic praise.\n"
        "2. improved_answer: a polished 90-150 word first-person spoken answer that directly answers the exact question. "
        "Write natural prose with no headings, STAR labels, or bullet points. Preserve the candidate's real facts and "
        "metrics; never invent employers, numbers, or outcomes. If a metric is absent, include one clearly marked "
        "bracketed placeholder such as [add metric: e.g. 25% faster cycle time] rather than fabricating a number.\n"
        "3. coaching_breakdown.what_to_include, how_to_structure, and why_it_works must be specific to this transcript "
        "and question, not generic rubric boilerplate.\n"
        "4. coaching_message: one sharp headline sentence aligned to the score and weakest dimension.\n"
        "5. follow_up_question: one concise spoken challenge (max 28 words) that quotes or presses the candidate's "
        "weakest claim, ready for the interviewer to ask aloud immediately.\n\n"
        "Return ONLY valid JSON matching this exact schema: "
        '{"clarity":int,"relevance":int,"structure":int,"evidence":int,"conciseness":int,'
        '"overall":int,"feedback":str,"improved_answer":str,'
        '"coaching_breakdown":{"what_to_include":str,"how_to_structure":str,"why_it_works":str},'
        '"coaching_message":str,"follow_up_question":str}'
    )


def _evaluation_user_prompt(
    *,
    question: str,
    transcript: str,
    role_title: str,
    track: str,
    company_name: str,
    context: str,
) -> str:
    return (
        f"Track: {track}\nRole: {role_title}\nCompany/Investor: {company_name or 'N/A'}\n"
        f"Briefing context:\n{context.strip()[:1800] or 'N/A'}\n"
        f"Question: {question}\n"
        f"Candidate transcript:\n{transcript}\n"
    )


class NvidiaNimClient:
    """Thin async client for NVIDIA NIM microservices (or any OpenAI-compatible endpoint)."""

    def __init__(self) -> None:
        self.api_key = os.getenv("NVIDIA_API_KEY", "").strip()
        self.base_url = os.getenv("NVIDIA_NIM_BASE_URL", DEFAULT_NIM_BASE_URL).rstrip("/")
        self.model = os.getenv("NVIDIA_NIM_MODEL", DEFAULT_NIM_MODEL).strip()

    @property
    def is_configured(self) -> bool:
        return bool(self.api_key)

    def status(self) -> dict[str, Any]:
        return {
            "provider": "nvidia_nim" if self.is_configured else "local_deterministic",
            "configured": self.is_configured,
            "base_url": self.base_url,
            "model": self.model,
            "mode": "gpu_nim" if self.is_configured else "hybrid_fallback",
        }

    async def evaluate_answer(
        self,
        *,
        question: str,
        transcript: str,
        role_title: str,
        track: str,
        company_name: str = "",
        context: str = "",
    ) -> dict[str, Any] | None:
        if not self.is_configured:
            return None

        system_prompt = _evaluation_system_prompt()
        user_prompt = _evaluation_user_prompt(
            question=question,
            transcript=transcript,
            role_title=role_title,
            track=track,
            company_name=company_name,
            context=context,
        )

        started = time.perf_counter()
        try:
            async with httpx.AsyncClient(timeout=28.0) as client:
                resp = await client.post(
                    f"{self.base_url}/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": self.model,
                        "temperature": 0.2,
                        "max_tokens": 1100,
                        "response_format": {"type": "json_object"},
                        "chat_template_kwargs": {"enable_thinking": False},
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                    },
                )
            if resp.status_code != 200:
                logger.warning("NIM evaluate HTTP %s: %s", resp.status_code, resp.text[:300])
                return None

            payload = resp.json()
            raw_content = (payload["choices"][0]["message"].get("content") or "").strip()
            if not raw_content:
                logger.warning("NIM evaluate empty content")
                return None
            if raw_content.startswith("```"):
                raw_content = raw_content.strip("`").removeprefix("json").strip()
            start_idx = raw_content.find("{")
            end_idx = raw_content.rfind("}")
            if start_idx != -1 and end_idx != -1:
                raw_content = raw_content[start_idx : end_idx + 1]
            raw_content = re.sub(r",\s*([}\]])", r"\1", raw_content)
            parsed = json.loads(raw_content, strict=False)
            parsed["_meta"] = {
                "provider": "nvidia_nim",
                "model": self.model,
                "latency_ms": round((time.perf_counter() - started) * 1000, 1),
            }
            return parsed
        except Exception:
            logger.exception("NIM evaluate failed")
            return None

    async def generate_questions(
        self,
        *,
        role_title: str,
        track: str,
        difficulty: str,
        count: int,
        company_name: str = "",
        context: str = "",
    ) -> list[str] | None:
        if not self.is_configured or (not context.strip() and not company_name.strip()):
            return None

        system_prompt = (
            "You are Voxorix's executive interview architect. "
            f"Generate EXACTLY {count} sharp, realistic, non-generic interview questions tailored to the candidate's "
            "role, track, company/investor, and provided briefing context (resume, JD, pitch deck, or objection playbook). "
            'Return ONLY valid JSON: {"questions": ["q1", "q2", ...]}'
        )
        user_prompt = (
            f"Track: {track}\nRole: {role_title}\nDifficulty: {difficulty}\n"
            f"Company/Investor: {company_name or 'N/A'}\n"
            f"Briefing context:\n{context.strip()[:3500]}\n"
        )
        try:
            async with httpx.AsyncClient(timeout=18.0) as client:
                resp = await client.post(
                    f"{self.base_url}/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": self.model,
                        "temperature": 0.45,
                        "max_tokens": 700,
                        "response_format": {"type": "json_object"},
                        "chat_template_kwargs": {"enable_thinking": False},
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                    },
                )
            if resp.status_code != 200:
                return None
            raw = (resp.json()["choices"][0]["message"].get("content") or "").strip()
            if raw.startswith("```"):
                raw = raw.strip("`").removeprefix("json").strip()
            s, e = raw.find("{"), raw.rfind("}")
            if s != -1 and e != -1:
                raw = raw[s : e + 1]
            raw = re.sub(r",\s*([}\]])", r"\1", raw)
            parsed = json.loads(raw, strict=False)
            qs = parsed.get("questions")
            if isinstance(qs, list):
                cleaned = [str(q).strip() for q in qs if str(q).strip()]
                if len(cleaned) >= 1:
                    return cleaned[:count]
            return None
        except Exception:
            logger.exception("NIM generate_questions failed")
            return None

    async def stream_evaluate_answer(
        self,
        *,
        question: str,
        transcript: str,
        role_title: str,
        track: str,
        company_name: str = "",
        context: str = "",
    ) -> AsyncIterator[dict[str, Any]]:
        """Stream evaluation tokens from NVIDIA NIM and yield a final parsed result."""
        if not self.is_configured:
            return

        system_prompt = _evaluation_system_prompt()
        user_prompt = _evaluation_user_prompt(
            question=question,
            transcript=transcript,
            role_title=role_title,
            track=track,
            company_name=company_name,
            context=context,
        )

        started = time.perf_counter()
        buf: list[str] = []
        try:
            async with httpx.AsyncClient(timeout=35.0) as client:
                async with client.stream(
                    "POST",
                    f"{self.base_url}/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": self.model,
                        "temperature": 0.2,
                        "max_tokens": 1100,
                        "stream": True,
                        "chat_template_kwargs": {"enable_thinking": False},
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                    },
                ) as resp:
                    if resp.status_code != 200:
                        logger.warning("NIM stream returned HTTP %s", resp.status_code)
                        return
                    async for line in resp.aiter_lines():
                        if not line or not line.startswith("data:"):
                            continue
                        chunk_str = line[5:].strip()
                        if chunk_str == "[DONE]":
                            break
                        try:
                            chunk = json.loads(chunk_str)
                            delta = chunk["choices"][0]["delta"].get("content") or ""
                            if delta:
                                buf.append(delta)
                                yield {"type": "delta", "text": delta}
                        except Exception:
                            continue

            raw_content = "".join(buf).strip()
            if not raw_content:
                return
            if raw_content.startswith("```"):
                raw_content = raw_content.strip("`").removeprefix("json").strip()
            s, e = raw_content.find("{"), raw_content.rfind("}")
            if s != -1 and e != -1:
                raw_content = raw_content[s : e + 1]
            raw_content = re.sub(r",\s*([}\]])", r"\1", raw_content)
            parsed = json.loads(raw_content, strict=False)
            parsed["_meta"] = {
                "provider": "nvidia_nim",
                "model": self.model,
                "latency_ms": round((time.perf_counter() - started) * 1000, 1),
            }
            yield {"type": "result", "data": parsed}
        except Exception:
            logger.exception("NIM stream_evaluate_answer failed")
            return
