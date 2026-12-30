"""Calibrated STAR rubric evaluator, model-answer builder, and follow-up generator."""

from __future__ import annotations

import re
from typing import Any

FILLER_WORDS = {
    "okay", "ok", "yes", "no", "hello", "hi", "hey", "thanks", "thank", "fine",
    "good", "alright", "right", "well", "just", "like", "yeah", "um", "uh",
}

ACTIVE_FILLER_RE = re.compile(
    r"\b(?:um+|uh+|er+|ah+|like|you know|basically|literally|actually|sort of|kind of|i mean)\b",
    re.I,
)

MIC_CHECK_PHRASES = (
    "can you hear me", "testing testing", "mic check", "audio test", "are you there",
)

OWNERSHIP_RE = re.compile(
    r"\b(?:i|my team and i)\s+(?:personally\s+)?(?:led|built|decided|owned|designed|launched|"
    r"implemented|created|drove|introduced|negotiated|proposed|chose|moved|rebuilt|ran|managed|"
    r"secured|closed|handled|resolved|diagnosed|aligned|prioritized|persuaded|convinced|established|"
    r"reduced|increased|cut|grew|saved|improved|delivered|shipped|fixed|escalated|partnered|took|"
    r"set|defined|started|asked|pushed|recommended|reorganized|automated|simplified|identified|"
    r"analyzed|interviewed|mapped|tested|validated|found|noticed|learned|reviewed|re-?engaged|"
    r"re-?opened|converted|expanded|launched|won|generated|earned|produced)\b",
    re.I,
)

STRONG_METRIC_RE = re.compile(
    r"(?:\$\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|m|b|million|billion))?"
    r"|\b\d[\d,]*(?:\.\d+)?\s?(?:%|(?:percent|bps|x|ms|sec(?:ond)?s?|min(?:ute)?s?|hours?|days?|"
    r"weeks?|months?|quarters?|years?)\b)"
    r"|\b\d[\d,]*(?:\.\d+)?\s+(?:[a-z-]+\s+){0,2}(?:users?|customers?|accounts?|deals?|leads?|"
    r"calls?|meetings?|reps?|seats?|teams?|people|engineers?|managers?)\b"
    r"|\b(?:doubled|tripled|halved|cut in half|\d+(?:\.\d+)?x)\b)",
    re.I,
)

NONSENSE_RE = re.compile(
    r"\b(?:asdf+|qwer+|zxcv+|hjkl+|uiop+|blah+|lorem|ipsum|dolor|foo|bar|baz)\b",
    re.I,
)
PLAIN_NUMBER_RE = re.compile(r"\b\d[\d,]*(?:\.\d+)?\b")
TIMEFRAME_RE = re.compile(
    r"\b(?:within|over|after|by|in)\s+(?:the\s+)?(?:\d+\s+)?(?:weeks?|months?|quarters?|years?|days?|"
    r"hours?|q[1-4]|one|two|three|four|five|six)\b"
    r"|\b(?:weekly|monthly|quarterly|annually|per\s+(?:week|month|quarter|year)|"
    r"same quarter|next quarter|last quarter)\b",
    re.I,
)
VAGUE_RE = re.compile(r"\b(?:stuff|things|various|several|a lot|some things|whatever|etc|and so on)\b", re.I)

STOP_WORDS = {
    "about", "after", "again", "against", "also", "and", "any", "are", "because", "been",
    "before", "being", "both", "but", "can", "could", "did", "does", "doing", "done", "each",
    "for", "from", "get", "give", "had", "has", "have", "her", "here", "him", "his", "how",
    "into", "its", "just", "like", "make", "many", "more", "most", "much", "must", "not",
    "now", "off", "one", "only", "our", "out", "over", "own", "please", "really", "role",
    "same", "say", "she", "should", "some", "such", "take", "tell", "than", "that", "the",
    "their", "them", "then", "there", "these", "they", "thing", "things", "this", "those",
    "through", "time", "too", "under", "very", "want", "was", "way", "we", "well", "were",
    "what", "when", "where", "which", "while", "who", "why", "will", "with", "would", "you",
    "your", "describe", "walk", "question", "answer", "interview", "briefly", "example",
    "specific", "specifics", "actually", "really", "kind", "sort", "using", "used",
}

TOPIC_GROUPS: list[set[str]] = [
    {"objection", "objections", "pushback", "budget", "spend", "funding", "afford", "cost",
     "price", "pricing", "discount", "discounting", "procurement", "security", "compliance",
     "legal", "risk", "stalled", "stall", "champion", "dark", "reopen", "re-open", "momentum",
     "deal", "deals", "pipeline", "prospect", "buyer", "customer", "client", "quota",
     "revenue", "sales", "negotiate", "negotiation", "enterprise", "contract"},
    {"pitch", "investor", "investors", "fundraising", "raise", "raise", "market", "moat",
     "defensible", "copy", "copying", "incumbent", "incumbents", "competitor", "barrier",
     "advantage", "unit", "economics", "margin", "gross", "cac", "payback", "ltv", "arr",
     "mrr", "traction", "pilot", "partners", "design", "repeatable", "annual", "contracts",
     "growth", "gtm", "founder", "seed", "series"},
    {"team", "manager", "stakeholder", "stakeholders", "conflict", "disagreement", "failure",
     "failed", "mistake", "missed", "deadline", "tradeoff", "tradeoffs", "project", "led",
     "managed", "delivered", "outcome", "impact", "challenge", "problem", "solution"},
]

STRUCTURE_PATTERNS = {
    "context": re.compile(
        r"\b(?:when|while|during|in my (?:previous|last|current) (?:role|job|team)|our team|"
        r"we faced|we had|the challenge|the problem|at the time|at my last|today|currently|"
        r"in my last role|in my previous role|we help|our pilot|most customers)\b",
        re.I,
    ),
    "task": re.compile(
        r"\b(?:needed to|had to|responsible for|my goal|target was|asked to|tasked with|"
        r"my job was|objective was|my role was|lacked|struggled|at risk)\b",
        re.I,
    ),
    "result": re.compile(
        r"\b(?:as a result|resulted in|which led to|which meant|outcome|impact was|"
        r"reached|drove|generated|earned|produced|won|converted|expanded|resulting in|"
        r"we (?:reduced|increased|grew|saved|closed|improved|delivered|shipped|achieved|cut|reached)|"
        r"i (?:reduced|increased|grew|saved|closed|improved|delivered|shipped|achieved|cut))\b",
        re.I,
    ),
}

SEQUENCE_RE = re.compile(
    r"\b(?:first|then|next|after that|finally|so i|i decided|i started|i proposed|i introduced|"
    r"i created|i implemented|i ran|before|until|once)\b",
    re.I,
)

CONNECTOR_RE = re.compile(
    r"\b(?:because|so that|which meant|as a result|therefore|however|instead|first|then|next|"
    r"finally|after that|the reason|that is why)\b",
    re.I,
)

STAKEHOLDER_RE = re.compile(
    r"\b(?:customer|customers|client|clients|team|manager|director|vp|executive|stakeholder|"
    r"stakeholders|engineering|sales|marketing|finance|procurement|legal|security|partner|"
    r"partners|founder|investor|board|users?|reps?|engineers?|account executives?|buyer|buyers|"
    r"prospect|prospects|accounts?|leaders?)\b",
    re.I,
)

RESULT_VERBS_RE = re.compile(
    r"\b(?:reduced|increased|grew|saved|improved|delivered|shipped|achieved|closed|cut|"
    r"shortened|lifted|boosted|doubled|tripled|accelerated|converted|retained|expanded|"
    r"reached|drove|generated|earned|produced|won|resulting)\b",
    re.I,
)


def _tokens(text: str) -> list[str]:
    return re.findall(r"[a-z0-9']+", (text or "").lower())


def _meaningful_words(lower: str) -> list[str]:
    return [w for w in _tokens(lower) if len(w) > 2 and w not in FILLER_WORDS]


def _content_words(text: str) -> list[str]:
    return [
        w for w in _tokens(text)
        if len(w) > 2 and w not in FILLER_WORDS and w not in STOP_WORDS
    ]


def _stem(word: str) -> str:
    w = word.lower()
    if len(w) > 4 and w.endswith("ies"):
        return w[:-3] + "y"
    for suffix in ("ing", "ed", "es", "s"):
        if w.endswith(suffix) and len(w) - len(suffix) >= 4:
            return w[: -len(suffix)]
    return w


def _clamp(val: float) -> int:
    return max(0, min(100, round(val)))


def _extract_metrics(text: str) -> list[str]:
    found = [m.group(0).strip() for m in STRONG_METRIC_RE.finditer(text or "")]
    return list(dict.fromkeys(found))


def is_substantive_answer(transcript: str) -> bool:
    raw = (transcript or "").strip()
    if not raw:
        return False
    lower = raw.lower()
    if lower in {"[blank]", "[silence]", "[music]", "[noise]"}:
        return False
    words = _meaningful_words(lower)
    if len(words) < 6:
        return False
    if len(words) < 12 and any(p in lower for p in MIC_CHECK_PHRASES):
        return False
    nonsense = NONSENSE_RE.findall(lower)
    if len(nonsense) >= 2 or (nonsense and len(words) < 12):
        return False
    if len(words) >= 8:
        unique_ratio = len(set(words)) / len(words)
        if unique_ratio < 0.35:
            return False
    if re.search(r"(.)\1{5,}", lower):
        return False
    return True


def _question_category(question: str) -> str:
    q = (question or "").lower()
    if re.search(r"introduce yourself|your background|walk me through your (?:background|experience)|tell me about yourself", q):
        return "intro"
    if re.search(r"60[- ]?second.*pitch|pitch:|painful problem.*for whom|problem are you solving", q):
        return "pitch"
    if re.search(r"moat|defensible|incumbents? copy|copying", q):
        return "moat"
    if re.search(r"unit economics|gross margin|cac|payback|ltv|cost curve", q):
        return "unit_economics"
    if re.search(r"customers? will pay|pay repeatedly|proves? customers|evidence.*pay|traction", q):
        return "proof"
    if re.search(r"design partners|repeatable annual|annual contracts|first 10", q):
        return "design_partners"
    if re.search(r"internal tool|no budget|already have", q):
        return "no_budget"
    if re.search(r"security|procurement|discount", q):
        return "procurement"
    if re.search(r"stalled|re-?open|goes dark|champion.*dark|quarter-end", q):
        return "stalled"
    if re.search(r"missed|failure|failed|mistake|conflict|disagreement|difficult tradeoff", q):
        return "failure"
    if re.search(r"45[- ]?second|value pitch|executive value|skeptical vp|value proposition", q):
        return "value_pitch"
    return "behavioral"


def _metric_phrase(transcript: str) -> str:
    metrics = _extract_metrics(transcript)
    if metrics:
        return " and ".join(metrics[:2])
    return "[add a measurable outcome]"


def build_model_answer(
    question: str,
    role_title: str,
    transcript: str = "",
    company_name: str = "",
) -> str:
    category = _question_category(question)
    role = role_title or "this role"
    company = company_name or "the target customer"
    metric = _metric_phrase(transcript)

    if category == "intro":
        return (
            f"I am a {role} who turns ambiguous commercial problems into measurable outcomes. "
            "In my most recent role, I owned a priority initiative end to end: I diagnosed the real "
            "constraint, aligned stakeholders around a few leading indicators, and drove a tight "
            f"execution cadence. The result was {metric}. What I bring to this role is a repeatable "
            "operating pattern: ask sharper questions first, make tradeoffs explicit, and stay "
            "accountable for the number."
        )
    if category == "pitch":
        return (
            "We help revenue teams and founders solve a painful workflow problem at a moment when "
            "buyers need a faster, more credible path to results. Today, teams rely on fragmented tools "
            "and manual handoffs that get slower and more expensive as volume grows. Our approach turns "
            f"that workflow into a measurable outcome, and we have already demonstrated {metric} with "
            "early customers. With this round, we will fund a focused go-to-market motion and prove "
            "repeatable expansion. The ask is tied directly to reaching the next proof point, not to "
            "adding headcount for its own sake."
        )
    if category == "moat":
        return (
            "Our moat is not a single feature; it is the compounding loop between proprietary workflow "
            "data, switching costs, and speed of deployment. Every customer engagement improves our "
            "benchmarks and playbooks, which makes the next deployment faster and more accurate. "
            "Because we sit inside the daily workflow and connect to systems of record, ripping us out "
            "means recreating both the integration and the operating cadence. Early proof already shows "
            f"{metric}, and an incumbent would need years of focused execution to replicate that data "
            "and embedded process."
        )
    if category == "unit_economics":
        return (
            "Our unit economics start with a clear value metric: customers pay for an outcome, not "
            "just seats. Today, our gross margin is [add margin %], and implementation cost is falling "
            "as onboarding becomes productized. CAC payback is [add payback period], with expansion "
            "coming from usage growth and additional teams after the first successful workflow. The "
            f"proof point we watch is {metric}; if payback lengthens, we slow spend and fix onboarding "
            "before scaling the channel."
        )
    if category == "proof":
        return (
            "The strongest evidence that customers will pay repeatedly is not survey intent; it is "
            "repeat purchase behavior. I would show cohort retention, expansion after the first paid "
            "deployment, and the share of revenue from renewals or multi-year commitments. For a "
            "company like this, the proof is whether teams keep using the product in real workflows "
            f"after the pilot and expand across teams. A credible proof point is {metric}, paired with "
            "a clear payback period and a repeatable reason customers grow. That pattern demonstrates "
            "durable value rather than a one-off pilot."
        )
    if category == "design_partners":
        return (
            "Moving from ten design partners to repeatable annual contracts requires turning bespoke "
            "help into a repeatable motion. I would cluster partners by use case and buying trigger, "
            "identify the two or three onboarding steps that actually predict activation, and package "
            "them into a standard deployment playbook. Then I would set qualification gates for "
            "annual-contract fit: a clear economic buyer, a measurable use case, and a defined security "
            f"and procurement path. The result I would target is {metric}, measured by annual contracts "
            "won within a set window rather than logos alone."
        )
    if category == "no_budget":
        return (
            "When a buyer says they already have an internal tool and no budget, I treat it as a "
            "prioritization signal, not a rejection. I acknowledge the status quo, then ask what "
            "breaks first as volume or scrutiny increases, who absorbs the cost of that failure, and "
            "what would have to be true to reallocate spend. If the pain is urgent, I propose a narrow "
            "paid diagnostic or milestone-based pilot tied to one metric instead of discounting. If it "
            f"is not urgent, I qualify out quickly. In the last stalled deal where I used that approach, "
            f"the result was {metric}."
        )
    if category == "stalled":
        return (
            "When a deal stalls or my champion goes dark, I stop adding pressure and start diagnosing. "
            "I send a short note that makes it easy to say no: I recap the business case we agreed on, "
            "name the two likely blockers—priority or internal alignment—and offer a concrete next "
            "step. In parallel, I identify one other stakeholder who owns the metric and ask for a "
            f"joint working session. In the last deal where I used that sequence, the result was {metric}."
        )
    if category == "procurement":
        return (
            "I handle security and procurement objections by separating risk from price. First, I ask "
            "which control or review is actually blocking approval and who signs off. Then I bring in "
            "the right technical owner early, map our documentation to their checklist, and agree a "
            "timeline for each remaining step. On discount pressure, I tie any concession to a clear "
            f"trade—term length, volume, or a reference commitment—so we protect value. The result was {metric}."
        )
    if category == "value_pitch":
        return (
            f"Most {role} buyers I speak with are not short of features—they are short of a credible "
            "path to a business outcome. My opening is built around that gap: I name the cost of the "
            "status quo, ask two diagnostic questions to confirm where the handoff breaks, and connect "
            "one proof point to the specific metric the buyer owns. Then I propose a small, time-boxed "
            f"next step tied to that metric. In practice, that approach moved {metric}."
        )
    if category == "failure":
        return (
            "In a recent project, we missed an important deadline because I underestimated a dependency "
            "and assumed another team was tracking it. I owned that gap immediately: I told stakeholders "
            "what slipped, rebuilt the plan around the real critical path, and set a daily checkpoint "
            f"until we recovered. The result was {metric}, and I changed my operating habit by mapping "
            "dependencies explicitly before committing to a date. The lesson stuck: ownership means "
            "surfacing risk early, not protecting a plan that no longer fits reality."
        )
    return (
        f"In a recent {role} situation, we faced a clear challenge: an important outcome was at risk "
        "and the team needed a sharper path forward. I owned the response by diagnosing the biggest "
        "constraint, aligning the key stakeholders on the tradeoff, and setting a short feedback loop "
        "so we could adjust quickly. I personally made the key decision, drove the execution cadence, "
        f"and measured progress against one clear outcome. The result was {metric}. The lesson I carry "
        "forward is to make the decision explicit, define how we will know it is working, and adjust "
        "before the deadline—not after."
    )


def _coaching_breakdown(
    weakest: str,
    metrics: list[str],
    ownership_hits: int,
    categories: str,
    question: str,
) -> dict[str, str]:
    metric_example = metrics[0] if metrics else "[add a metric: %, $, time, or volume]"
    if weakest == "evidence":
        what = (
            f"Add one verifiable before/after metric (for example, {metric_example if metrics else '42% faster cycle time'}) "
            "and state how you measured it; avoid unsupported claims like 'a lot better'."
        )
    elif weakest == "structure":
        what = (
            "State the constraint in one sentence, spend most of the answer on the specific decision "
            "you owned, and close with a result that answers the question."
        )
    elif weakest == "relevance":
        what = (
            "Tie each sentence back to the exact question asked; drop background that does not help "
            "the listener see your judgment or outcome."
        )
    elif weakest == "clarity":
        what = (
            "Lead with the headline, use shorter spoken sentences, and cut filler so the listener can "
            "follow your logic on the first pass."
        )
    else:
        what = (
            "Keep only the details that change the outcome: one line of context, your key decisions, "
            "and the result—trim repetition and throat-clearing."
        )

    if categories in {"pitch", "moat", "unit_economics", "proof", "design_partners"}:
        how = (
            "Use a tight founder arc: problem → insight → proof → ask. In 60-120 words, include one "
            "proof point and make the next milestone explicit."
        )
    elif categories in {"no_budget", "stalled", "procurement", "value_pitch"}:
        how = (
            "Use pressure-test structure: acknowledge the objection → diagnose with 1-2 sharp questions "
            "→ make a specific move → state the measurable next outcome."
        )
    else:
        how = (
            "Use STAR without announcing the labels: 1 sentence of context, 2-3 sentences on the decision "
            "and action you personally owned, then 1 sentence with a concrete result."
        )

    gap_reason = {
        "evidence": "Hiring managers cannot verify impact without a number, timeframe, or concrete proof point.",
        "structure": "A clear arc lets the panel trace your ownership from context to result without guessing.",
        "relevance": "Senior evaluators reward answers that answer the exact question instead of a rehearsed story.",
        "clarity": "Spoken answers land faster when the main point is explicit and filler is removed.",
        "conciseness": "Tight answers signal executive judgment and leave room for a sharper follow-up.",
    }.get(weakest, "Specific, attributable evidence makes your judgment credible.")

    return {
        "what_to_include": what,
        "how_to_structure": how,
        "why_it_works": gap_reason,
    }


def _build_feedback(
    scores: dict[str, int],
    metrics: list[str],
    ownership_hits: int,
    word_count: int,
    target_max: int,
) -> str:
    strengths: list[str] = []
    gaps: list[str] = []

    if scores["structure"] >= 70:
        strengths.append("Your answer follows a clear arc from context to action and result.")
    elif scores["clarity"] >= 70:
        strengths.append("Your answer is easy to follow in a live conversation.")
    if metrics:
        strengths.append(f"You anchored the outcome with concrete evidence ({metrics[0]}).")
    elif scores["evidence"] >= 65:
        strengths.append("You used credible evidence and outcome language.")
    if ownership_hits:
        strengths.append("You made your personal ownership explicit.")
    if not strengths:
        strengths.append("You gave the panel a starting point, but the signal is still thin.")

    if not metrics:
        gaps.append("The result needs a verifiable metric (%, $, time saved, volume, or adoption) rather than a general claim.")
    if not ownership_hits:
        gaps.append("Use 'I decided…' or 'I led…' to separate your contribution from what the team did.")
    if scores["structure"] < 65:
        gaps.append("Move faster from context to the decision you owned, then land on the result.")
    if scores["relevance"] < 60:
        gaps.append("Tie the example more directly to what the question actually asks.")
    if scores["clarity"] < 65:
        gaps.append("Shorten sentences and cut filler so the main point lands in the first 15 seconds.")
    if word_count > target_max + 25:
        gaps.append("Trim the setup; spend more of the answer on your decision and outcome.")
    if not gaps:
        gaps.append("Sharpen the weakest dimension with one more specific detail or tradeoff.")

    return f"{strengths[0]} {gaps[0]}"

def evaluate_locally(
    question: str,
    transcript: str,
    role_title: str = "this role",
    track: str = "",
    company_name: str = "",
) -> dict[str, Any]:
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
            "improved_answer": build_model_answer(question, role_title, clean, company_name),
            "coaching_breakdown": {
                "what_to_include": "Name a concrete scenario, your personal decision, and the outcome.",
                "how_to_structure": "Use a natural STAR flow: 1 sentence of context, 2-3 sentences on your action, 1 sentence of measurable impact.",
                "why_it_works": "Evaluators score highest when they can trace individual ownership directly to an outcome.",
            },
            "coaching_message": "Give it another pass with one concrete example and a measurable result.",
            "follow_up_question": f"Can you walk me through one specific example from your {role_title} experience and what changed because of your action?",
        }

    lower = clean.lower()
    tokens = _tokens(lower)
    meaningful = _meaningful_words(lower)
    word_count = len(tokens)
    category = _question_category(question)

    metrics = _extract_metrics(clean)
    strong_metric_count = len(metrics)
    plain_numbers = set(PLAIN_NUMBER_RE.findall(clean))
    numeric_count = len(plain_numbers)

    ownership_hits = len(OWNERSHIP_RE.findall(clean))
    uses_first_person = bool(re.search(r"\bi\b|\bmy\b", lower))
    sequence_hits = len(SEQUENCE_RE.findall(clean))
    context_hits = len(STRUCTURE_PATTERNS["context"].findall(clean))
    task_hits = len(STRUCTURE_PATTERNS["task"].findall(clean))
    result_hits = len(STRUCTURE_PATTERNS["result"].findall(clean))
    result_verbs = len(RESULT_VERBS_RE.findall(clean))
    has_result = result_hits > 0 or result_verbs > 0
    connectors = len(CONNECTOR_RE.findall(clean))
    filler_count = len(ACTIVE_FILLER_RE.findall(clean))
    vague_count = len(VAGUE_RE.findall(clean))
    stakeholder_count = len(STAKEHOLDER_RE.findall(clean))
    has_timeframe = bool(TIMEFRAME_RE.search(clean))

    q_words = [
        w for w in _tokens(question)
        if len(w) > 2 and not w.isdigit() and w not in STOP_WORDS and w not in FILLER_WORDS
    ]
    q_stems = {_stem(w) for w in q_words}
    answer_stems = {_stem(w) for w in tokens}
    answer_vocab = set(tokens) | answer_stems

    matched_keywords = 0
    for qw in q_stems:
        targets = {qw}
        for group in TOPIC_GROUPS:
            group_stems = {_stem(w) for w in group}
            if qw in group_stems:
                targets |= group_stems
        if targets & answer_vocab:
            matched_keywords += 1
    keyword_ratio = matched_keywords / max(1, min(len(q_stems), 6)) if q_stems else 0.6
    keyword_ratio = min(1.0, keyword_ratio * 1.15)
    signal_ratio = min(1.0, (min(ownership_hits, 2) * 0.5 + min(strong_metric_count, 2) * 0.5 + min(result_hits + result_verbs, 1)) / 2.5)

    # Clarity: spoken comprehension, sentence control, filler discipline.
    sentences = [s for s in re.split(r"[.!?]+", clean) if s.strip()]
    avg_sentence = word_count / max(1, len(sentences))
    if 45 <= word_count <= 120:
        length_component = 25
    elif 28 <= word_count < 45 or 120 < word_count <= 150:
        length_component = 20
    elif 16 <= word_count < 28:
        length_component = 14
    else:
        length_component = 8
    sentence_component = 20 if 8 <= avg_sentence <= 26 else 14 if 5 <= avg_sentence <= 32 else 8
    connector_component = min(20, 4 + connectors * 4)
    ownership_component = 10 if ownership_hits else 5 if uses_first_person else 2
    filler_penalty = min(22, filler_count * 3) + min(6, int(filler_count / max(1, word_count) * 100))
    vague_penalty = min(8, vague_count * 2)
    clarity = _clamp(20 + length_component + sentence_component + connector_component + ownership_component - filler_penalty - vague_penalty)

    # Relevance: exact question coverage plus enough specificity to be an answer, not a tangent.
    if q_stems:
        relevance = 22 + keyword_ratio * 46 + signal_ratio * 20 + (8 if word_count >= 25 else 0)
        if keyword_ratio < 0.15:
            relevance = min(relevance, 58)
    else:
        relevance = 55 + (15 if word_count >= 25 else 0) + (10 if metrics else 0)
    relevance = _clamp(relevance)

    # Structure: context/stakes -> owned action -> result.
    context_score = min(1.0, (min(context_hits, 1) + min(task_hits, 1)) / 2) * 18
    action_score = min(1.0, (min(ownership_hits, 2) * 0.6 + min(sequence_hits, 2) * 0.4) / 2) * 30
    result_score = 22 if has_result else 0
    result_metric_bonus = 8 if has_result and strong_metric_count else 0
    signpost_score = min(10, sequence_hits * 3)
    structure = _clamp(12 + context_score + action_score + result_score + result_metric_bonus + signpost_score)
    if not has_result:
        structure = min(structure, 58)
    if ownership_hits == 0:
        structure = min(structure, 60)

    # Evidence: verifiable metrics, timeframe, stakeholders, causal attribution.
    metric_component = (
        min(strong_metric_count, 3) / 3 * 42
        if strong_metric_count
        else min(numeric_count, 3) / 3 * 18
    )
    timeframe_component = 12 if has_timeframe else 0
    stakeholder_component = min(stakeholder_count, 3) / 3 * 14
    causal_component = 12 if has_result and (ownership_hits or strong_metric_count) else 4 if has_result else 0
    specificity_component = 8 if (strong_metric_count and stakeholder_count) else 0
    evidence = _clamp(8 + metric_component + timeframe_component + stakeholder_component + causal_component + specificity_component)
    if strong_metric_count == 0:
        evidence = min(evidence, 52)

    # Conciseness: match spoken length to the prompt's time constraint.
    if "60-second" in question.lower() or "60 second" in question.lower():
        ideal_min, ideal_max = 90, 165
        target_max = 165
    elif "45-second" in question.lower() or "45 second" in question.lower():
        ideal_min, ideal_max = 65, 125
        target_max = 125
    elif "concise" in question.lower() or "brief" in question.lower():
        ideal_min, ideal_max = 30, 85
        target_max = 85
    else:
        ideal_min, ideal_max = 35, 110
        target_max = 110
    if ideal_min <= word_count <= ideal_max:
        conciseness = 95
    elif word_count < ideal_min:
        conciseness = max(25, 95 - (ideal_min - word_count) * 1.4)
    else:
        conciseness = max(35, 95 - (word_count - ideal_max) * 0.7)
    conciseness = _clamp(conciseness - min(25, filler_count * 3) - min(8, vague_count * 2))

    overall = _clamp(
        clarity * 0.20 + relevance * 0.22 + structure * 0.25 + evidence * 0.23 + conciseness * 0.10
    )
    if word_count < 14:
        overall = min(overall, 38)
    if ownership_hits == 0:
        overall = min(overall, 66)
    if strong_metric_count == 0:
        overall = min(overall, 78)

    scores = {
        "clarity": clarity,
        "relevance": relevance,
        "structure": structure,
        "evidence": evidence,
        "conciseness": conciseness,
    }
    weakest = min(scores, key=lambda k: scores[k])

    if overall < 40:
        coaching_message = "Thin signal. Rebuild around one concrete example with a decision you owned and a measurable result."
    elif overall < 60:
        coaching_message = f"Developing answer. Your fastest gain is {weakest}: tighten that dimension before adding more detail."
    elif overall < 75:
        coaching_message = f"Solid answer. Sharpening {weakest} will move this into top-decile territory."
    elif overall < 87:
        coaching_message = f"Strong answer. Polish {weakest} for an executive-ready finish."
    else:
        coaching_message = "Executive-ready. Clear ownership, specific evidence, and a disciplined close."

    if not metrics:
        follow_up = "You described the action—what exact metric moved because of your decision, and how did you measure it?"
    elif ownership_hits == 0:
        follow_up = "Which decision in that story was yours personally, and what would you do differently next time?"
    elif category in {"pitch", "moat", "unit_economics", "proof", "design_partners"}:
        follow_up = "Which assumption in that story would a skeptical investor challenge first, and what evidence would you bring?"
    elif category in {"no_budget", "stalled", "procurement", "value_pitch"}:
        follow_up = "If the buyer still says no after that, what would you ask next to separate a real blocker from a polite stall?"
    elif overall >= 78:
        follow_up = "What tradeoff did you reject to get that result, and how would your approach change at 10x scale?"
    else:
        follow_up = "How much of that result was directly attributable to your decision versus the team or market tailwinds?"

    return {
        "clarity": clarity,
        "relevance": relevance,
        "structure": structure,
        "evidence": evidence,
        "conciseness": conciseness,
        "overall": overall,
        "retry_required": False,
        "feedback": _build_feedback(scores, metrics, ownership_hits, word_count, target_max),
        "improved_answer": build_model_answer(question, role_title, clean, company_name),
        "coaching_breakdown": _coaching_breakdown(weakest, metrics, ownership_hits, category, question),
        "coaching_message": coaching_message,
        "follow_up_question": follow_up,
    }


def finalize_evaluation(
    result: dict[str, Any] | None,
    question: str,
    transcript: str,
    role_title: str,
    track: str = "",
    company_name: str = "",
) -> dict[str, Any]:
    """Normalize model output and enforce the same calibrated scoring guardrails."""
    fallback = evaluate_locally(question, transcript, role_title, track, company_name)
    if not result or not is_substantive_answer(transcript):
        return fallback

    def _score(key: str) -> int:
        try:
            value = float(result.get(key, fallback[key]))
        except (TypeError, ValueError):
            value = float(fallback[key])
        return _clamp(value)

    scores = {key: _score(key) for key in ("clarity", "relevance", "structure", "evidence", "conciseness")}
    if sum(scores.values()) == 0:
        return fallback

    overall = _clamp(
        scores["clarity"] * 0.20
        + scores["relevance"] * 0.22
        + scores["structure"] * 0.25
        + scores["evidence"] * 0.23
        + scores["conciseness"] * 0.10
    )
    if overall == 0:
        overall = fallback["overall"]

    raw_breakdown = result.get("coaching_breakdown")
    breakdown_raw = raw_breakdown if isinstance(raw_breakdown, dict) else {}
    breakdown = {
        "what_to_include": str(breakdown_raw.get("what_to_include") or "").strip() or fallback["coaching_breakdown"]["what_to_include"],
        "how_to_structure": str(breakdown_raw.get("how_to_structure") or "").strip() or fallback["coaching_breakdown"]["how_to_structure"],
        "why_it_works": str(breakdown_raw.get("why_it_works") or "").strip() or fallback["coaching_breakdown"]["why_it_works"],
    }
    improved = str(result.get("improved_answer") or "").strip()
    if len(improved) < 50:
        improved = fallback["improved_answer"]
    weakest = min(scores, key=lambda key: scores[key])
    if overall < 40:
        coaching_message = "Thin signal. Rebuild around one concrete example with a decision you owned and a measurable result."
    elif overall < 60:
        coaching_message = f"Developing answer. Your fastest gain is {weakest}: tighten that dimension before adding more detail."
    elif overall < 75:
        coaching_message = f"Solid answer. Sharpening {weakest} will move this into top-decile territory."
    elif overall < 87:
        coaching_message = f"Strong answer. Polish {weakest} for an executive-ready finish."
    else:
        coaching_message = "Executive-ready. Clear ownership, specific evidence, and a disciplined close."

    return {
        **scores,
        "overall": overall,
        "retry_required": bool(result.get("retry_required", False)) and overall == 0,
        "feedback": str(result.get("feedback") or "").strip() or fallback["feedback"],
        "improved_answer": improved,
        "coaching_breakdown": breakdown,
        "coaching_message": coaching_message,
        "follow_up_question": str(result.get("follow_up_question") or "").strip() or fallback["follow_up_question"],
    }
