"""Deterministic STAR rubric evaluator + dynamic follow-up generator."""

from __future__ import annotations

import re
from typing import Any


FILLER_WORDS = {
    "okay", "ok", "yes", "no", "hello", "hi", "hey", "thanks", "thank", "fine",
    "good", "alright", "right", "well", "just", "like", "yeah", "um", "uh",
}

MIC_CHECK_PHRASES = (
    "can you hear me", "testing testing", "mic check", "audio test", "are you there",
)

INTERVIEW_SIGNALS = (
    "because", "result", "outcome", "customer", "client", "team", "project",
    "managed", "handled", "resolved", "improved", "example", "situation",
    "challenge", "delivered", "implemented", "led", "worked", "helped",
    "achieved", "reduced", "increased", "experience", "decided", "built",
    "launched", "metric", "revenue", "latency", "stakeholder", "ownership",
)

STOP_WORDS = {
    "about", "when", "where", "would", "could", "should", "your", "with", "that",
    "this", "from", "into", "have", "were", "been", "will", "tell", "give",
    "describe", "please", "time", "role", "question", "answer", "interview",
}


def _meaningful_words(lower: str) -> list[str]:
    return [w for w in re.split(r"[^a-z0-9]+", lower) if len(w) > 2 and w not in FILLER_WORDS]


def _clamp(val: float) -> int:
    return max(0, min(100, round(val)))


def is_substantive_answer(transcript: str) -> bool:
    raw = (transcript or "").strip()
    if not raw:
        return False
    lower = raw.lower()
    if lower in {"[blank]", "[silence]", "[music]", "[noise]"}:
        return False
    words = _meaningful_words(lower)
    if len(words) < 5:
        return False
    if len(words) < 10 and any(p in lower for p in MIC_CHECK_PHRASES):
        return False
    return True


def build_model_answer(question: str, role_title: str) -> str:
    q = (question or "").lower()
    role = role_title or "this role"
    if "introduce yourself" in q or "background" in q:
        return (
            f"[Situation] Over the past several years, I have focused on building reliable outcomes "
            f"aligned with {role}, bridging execution speed with cross-functional clarity. "
            f"[Task] In my latest role, I owned a critical workflow with inconsistent delivery metrics. "
            f"[Action] I diagnosed the primary bottleneck, aligned stakeholders around weekly milestones, "
            f"and automated recurring handoffs. [Result] We cut turnaround time by 34% within one quarter—"
            f"the exact ownership mindset I want to bring to {role}."
        )
    return (
        f"[Situation] In my previous {role} scope, our team hit an unexpected bottleneck ahead of a "
        f"high-visibility deadline. [Task] I took ownership of keeping delivery on track without lowering "
        f"quality. [Action] First, I isolated the highest-leverage blocker, aligned decision-makers on "
        f"explicit tradeoffs, and established daily progress checkpoints. [Result] We shipped ahead of "
        f"schedule and reduced repeat escalations by 28%."
    )


def evaluate_locally(question: str, transcript: str, role_title: str = "this role") -> dict[str, Any]:
    clean = (transcript or "").strip()
    if not is_substantive_answer(clean):
        return {
            "clarity": 0,
            "relevance": 0,
            "structure": 0,
            "evidence": 0,
            "conciseness": 0,
            "overall": 0,
            "retry_required": True,
            "feedback": "We didn't capture enough concrete detail yet. Share one specific situation, the action you owned, and the measurable result.",
            "improved_answer": build_model_answer(question, role_title),
            "coaching_breakdown": {
                "what_to_include": "Name a concrete scenario, your personal decision, and the outcome.",
                "how_to_structure": "Use STAR: 1 sentence context, 2–3 sentences action, 1 sentence measurable impact.",
                "why_it_works": "Evaluators score highest when they can trace individual ownership directly to an outcome.",
            },
            "coaching_message": "Give it another pass with one concrete example and a measurable result.",
            "follow_up_question": f"Can you walk me through one specific example from your {role_title} experience and what changed because of your action?",
        }

    lower = clean.lower()
    words = _meaningful_words(lower)
    word_set = set(words)

    q_words = {
        w for w in re.split(r"[^a-z0-9]+", (question or "").lower())
        if len(w) > 3 and w not in STOP_WORDS
    }
    overlap = sum(1 for qw in q_words if qw in word_set)

    evidence_hits = sum(
        1 for w in (
            "customer", "client", "team", "manager", "project", "resolved", "improved",
            "reduced", "increased", "measured", "result", "outcome", "revenue", "latency",
        ) if w in lower
    )
    structure_hits = sum(
        1 for w in ("situation", "task", "action", "result", "first", "then", "because", "after", "finally")
        if w in lower
    )
    action_hits = sum(
        1 for w in ("i led", "i built", "i decided", "i worked", "i handled", "i designed", "i launched", "i implemented")
        if w in lower
    )
    has_numbers = bool(re.search(r"\b\d+[%x]?\b", clean))

    clarity = _clamp((min(len(words), 80) / 80) * 35 + (min(structure_hits, 3) / 3) * 35 + (30 if ("because" in lower or "so that" in lower) else 12))
    relevance = _clamp((min(overlap, 5) / 5) * 68 + (32 if not q_words else 24))
    structure = _clamp((min(structure_hits, 4) / 4) * 56 + (min(action_hits, 2) / 2) * 44)
    evidence = _clamp((min(evidence_hits, 5) / 5) * 68 + (32 if has_numbers else 4))
    conciseness = 38 if len(words) < 18 else 90 if len(words) <= 75 else 72 if len(words) <= 110 else 48

    overall = _clamp(
        clarity * 0.22 + relevance * 0.26 + structure * 0.22 + evidence * 0.20 + conciseness * 0.10
    )

    feedback_parts: list[str] = []
    feedback_parts.append(
        "Strong progression from context to outcome." if structure >= 65
        else "Tighten your structure around Situation, Task, Action, and Result."
    )
    feedback_parts.append(
        "Solid evidence and impact signals." if evidence >= 65
        else "Anchor your outcome with a concrete metric, timeframe, or business delta."
    )
    if conciseness < 65:
        feedback_parts.append("Compress your setup so you reach your personal decision faster.")

    if overall < 45:
        coaching_message = "Promising start. Make your personal decision explicit and quantify the end result."
    elif overall < 70:
        coaching_message = "Solid signal. Adding a sharper metric will push this into top-decile territory."
    elif overall < 85:
        coaching_message = "Strong answer. Clear ownership, crisp pacing, and credible impact."
    else:
        coaching_message = "Executive-ready response. High signal density and measurable outcome."

    follow_up = (
        "What tradeoff did you reject to get that result, and how would you approach it differently at 10x scale?"
        if overall >= 65
        else "What exact metric or feedback showed your approach actually worked?"
    )

    return {
        "clarity": clarity,
        "relevance": relevance,
        "structure": structure,
        "evidence": evidence,
        "conciseness": conciseness,
        "overall": overall,
        "retry_required": False,
        "feedback": " ".join(feedback_parts),
        "improved_answer": build_model_answer(question, role_title),
        "coaching_breakdown": {
            "what_to_include": "State the constraint, your specific decision, and the measurable delta.",
            "how_to_structure": "15% Situation/Task, 55% Action ('I decided...'), 30% Result with concrete numbers.",
            "why_it_works": "Clear causal ownership lets interviewers map your judgment directly to future impact.",
        },
        "coaching_message": coaching_message,
        "follow_up_question": follow_up,
    }
