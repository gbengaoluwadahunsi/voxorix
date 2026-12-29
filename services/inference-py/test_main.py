"""Basic contract tests for Voxorix FastAPI Inference Engine."""

from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


def test_healthz():
    r = client.get("/healthz")
    assert r.status_code == 200
    data = r.json()
    assert data["status"] == "ok"
    assert data["service"] == "voxorix-inference-py"


def test_create_session_and_evaluate():
    s = client.post("/api/v1/sessions", json={"role_title": "Software Engineer", "length": "quick"})
    assert s.status_code == 200
    session = s.json()
    assert len(session["questions"]) == 3

    ev = client.post(
        "/api/v1/evaluate",
        json={
            "session_id": session["session_id"],
            "question_id": 1,
            "question_text": session["questions"][0]["text"],
            "transcript": (
                "In my previous team, we faced a severe latency spike affecting enterprise customers. "
                "First, I profiled the inference pipeline and decided to introduce request batching and caching. "
                "As a result, we reduced p95 latency by 42% and improved reliability for 10,000 daily users."
            ),
            "role_title": "Software Engineer",
        },
    )
    assert ev.status_code == 200
    data = ev.json()
    assert data["score"] > 50
    assert data["retry_required"] is False
    assert data["inference_meta"]["provider"] in {"nvidia_nim", "local_deterministic"}
