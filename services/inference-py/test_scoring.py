"""Calibration and model-answer tests for the deterministic evaluator."""

from providers.evaluator import evaluate_locally, finalize_evaluation, is_substantive_answer


def test_non_answers_score_zero():
    for transcript in ["", "um uh like yeah okay", "can you hear me testing testing", "asdf qwer zxcv blah blah blah"]:
        result = evaluate_locally("Tell me about a time you led a project.", transcript)
        assert result["overall"] == 0
        assert result["retry_required"] is True
        assert is_substantive_answer(transcript) is False


def test_scores_separate_weak_and_strong_answers():
    weak = evaluate_locally(
        "Your prospect says they have no budget. How do you respond?",
        "I would just tell them we are the best and offer a discount so they buy.",
    )
    strong = evaluate_locally(
        'Your prospect says: "We already have an internal tool and no budget." How do you respond right now?',
        "When a buyer says they already have an internal tool and no budget, I treat it as a prioritization "
        "signal rather than a rejection. First, I ask what breaks first as volume grows and who absorbs the "
        "cost of failure. I decided to reframe the conversation around a narrow paid diagnostic tied to one "
        "metric instead of discounting. As a result, I re-opened a stalled $85,000 opportunity and closed "
        "it in 30 days without cutting price.",
        "Enterprise Account Executive",
        "sales_enablement",
    )
    assert weak["overall"] < 50
    assert strong["overall"] > 70
    assert strong["evidence"] > weak["evidence"]


def test_model_answer_is_question_specific_and_preserves_metrics():
    sales = evaluate_locally(
        'Your prospect says: "We already have an internal tool and no budget." How do you respond right now?',
        "In my last role I decided to reframe a stalled deal around a paid diagnostic, and as a result I "
        "re-opened an $85,000 opportunity and closed it in 30 days.",
        "Enterprise Account Executive",
        "sales_enablement",
    )
    pitch = evaluate_locally(
        "Give me your 60-second pitch: what painful problem are you solving, for whom, and why now?",
        "We help revenue teams rehearse high-pressure conversations. Today, sellers practice with static "
        "scripts. I built a live panel with spoken follow-ups, and our pilot with 14 teams reached 92% "
        "week-four retention and $40,000 in ARR.",
        "Founder / Pitch",
        "pitch",
    )
    assert sales["improved_answer"] != pitch["improved_answer"]
    assert "$85,000" in sales["improved_answer"]
    assert "92%" in pitch["improved_answer"]


def test_finalize_replaces_empty_model_output():
    strong_transcript = (
        "When our renewal pipeline stalled, I decided to rebuild the onboarding plan around the top three "
        "activation steps. As a result, we increased renewal rate by 18% and saved $120,000 in ARR."
    )
    result = finalize_evaluation(
        {
            "clarity": 0,
            "relevance": 0,
            "structure": 0,
            "evidence": 0,
            "conciseness": 0,
            "overall": 0,
            "feedback": "",
            "improved_answer": "",
            "coaching_breakdown": {},
            "coaching_message": "",
            "follow_up_question": "",
        },
        "How do you save a stalled renewal?",
        strong_transcript,
        "Customer Success Manager",
    )
    assert result["overall"] > 0
    assert len(result["improved_answer"]) > 50
    assert result["feedback"]
    assert result["follow_up_question"]
