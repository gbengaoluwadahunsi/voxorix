"""Free Starter plan: can create sessions with limits; Pro is unrestricted."""

from __future__ import annotations

import os
import sys
from pathlib import Path
from unittest.mock import MagicMock, PropertyMock, patch

os.environ.setdefault("NEUTTS_TELEMETRY", "0")
sys.path.insert(0, str(Path(__file__).parent))

from fastapi.testclient import TestClient  # noqa: E402

from main import app, billing, db  # noqa: E402
from providers.billing import StripeBilling  # noqa: E402
from providers.database import NeonDatabase  # noqa: E402

client = TestClient(app)


def _mock_user() -> dict:
    return {"id": 7, "email": "u@example.com", "name": "", "password_hash": ""}


def _payload(**overrides) -> dict:
    base = {
        "role_title": "Enterprise Account Executive",
        "track": "sales_enablement",
        "difficulty": "Realistic",
        "length": "quick",
        "style": "Supportive",
        "mode": "SINGLE",
        "company_name": "",
        "context": "",
    }
    base.update(overrides)
    return base


def test_free_tier_allows_supportive_quick_1on1():
    """A signed-in free user can start a Supportive 1-on-1 quick session."""
    with patch("main._optional_user", return_value=_mock_user()), \
         patch.object(StripeBilling, "enforce", new_callable=PropertyMock, return_value=True), \
         patch.object(db, "get_billing", return_value={"status": "inactive"}), \
         patch.object(db, "count_user_sessions_this_week", return_value=0):
        r = client.post("/api/v1/sessions", json=_payload())
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["style"] == "Supportive"
    assert body["mode"] == "SINGLE"


def test_free_tier_blocks_non_supportive_style():
    with patch("main._optional_user", return_value=_mock_user()), \
         patch.object(StripeBilling, "enforce", new_callable=PropertyMock, return_value=True), \
         patch.object(db, "get_billing", return_value={"status": "inactive"}):
        r = client.post("/api/v1/sessions", json=_payload(style="Challenging"))
    assert r.status_code == 402
    assert "Supportive" in r.json()["detail"]


def test_free_tier_blocks_panel_mode():
    with patch("main._optional_user", return_value=_mock_user()), \
         patch.object(StripeBilling, "enforce", new_callable=PropertyMock, return_value=True), \
         patch.object(db, "get_billing", return_value={"status": "inactive"}):
        r = client.post("/api/v1/sessions", json=_payload(mode="PANEL"))
    assert r.status_code == 402
    assert "panel" in r.json()["detail"].lower()


def test_free_tier_blocks_deep_rooms():
    with patch("main._optional_user", return_value=_mock_user()), \
         patch.object(StripeBilling, "enforce", new_callable=PropertyMock, return_value=True), \
         patch.object(db, "get_billing", return_value={"status": "inactive"}):
        r = client.post("/api/v1/sessions", json=_payload(length="standard"))
    assert r.status_code == 402
    assert "5-question" in r.json()["detail"] or "deep" in r.json()["detail"].lower()


def test_free_tier_weekly_limit_blocks_third_session():
    with patch("main._optional_user", return_value=_mock_user()), \
         patch.object(StripeBilling, "enforce", new_callable=PropertyMock, return_value=True), \
         patch.object(NeonDatabase, "is_configured", new_callable=PropertyMock, return_value=True), \
         patch.object(db, "get_billing", return_value={"status": "inactive"}), \
         patch.object(db, "count_user_sessions_this_week", return_value=2):
        r = client.post("/api/v1/sessions", json=_payload())
    assert r.status_code == 402
    assert "2 sessions per week" in r.json()["detail"]


def test_pro_user_is_not_gated():
    with patch("main._optional_user", return_value=_mock_user()), \
         patch.object(StripeBilling, "enforce", new_callable=PropertyMock, return_value=True), \
         patch("main._is_pro_record", return_value=True):
        r = client.post("/api/v1/sessions", json=_payload(style="Challenging", mode="PANEL", length="standard"))
    assert r.status_code == 200, r.text


def test_signed_out_user_sees_friendly_prompt():
    with patch("main._optional_user", return_value=None), \
         patch.object(StripeBilling, "enforce", new_callable=PropertyMock, return_value=True):
        r = client.post("/api/v1/sessions", json=_payload())
    assert r.status_code == 401
    assert "Starter" in r.json()["detail"]


def _admin_user() -> dict:
    return {"id": 42, "email": "admin@voxorix.test", "name": "Admin", "password_hash": ""}


def test_admin_bypasses_all_free_tier_gates():
    """An admin email gets Pro-equivalent access without a Stripe record."""
    with patch("main._optional_user", return_value=_admin_user()), \
         patch("main.ADMIN_EMAILS", frozenset({"admin@voxorix.test"})), \
         patch.object(StripeBilling, "enforce", new_callable=PropertyMock, return_value=True):
        r = client.post(
            "/api/v1/sessions",
            json=_payload(style="Challenging", mode="PANEL", length="standard"),
        )
    assert r.status_code == 200, r.text


def test_admin_match_is_case_insensitive():
    user = {"id": 43, "email": "Admin@Voxorix.Test", "name": "", "password_hash": ""}
    with patch("main._optional_user", return_value=user), \
         patch("main.ADMIN_EMAILS", frozenset({"admin@voxorix.test"})), \
         patch.object(StripeBilling, "enforce", new_callable=PropertyMock, return_value=True):
        r = client.post("/api/v1/sessions", json=_payload(style="Challenging"))
    assert r.status_code == 200, r.text


def test_billing_status_reports_admin_plan():
    with patch("main._optional_user", return_value=_admin_user()), \
         patch("main.ADMIN_EMAILS", frozenset({"admin@voxorix.test"})):
        r = client.get("/api/v1/billing/status")
    assert r.status_code == 200
    body = r.json()
    assert body["active"] is True
    assert body["admin"] is True
    assert body["plan"] == "admin"


def test_non_admin_subscriber_is_not_admin():
    """A paying subscriber is Pro but not admin."""
    with patch("main._optional_user", return_value=_mock_user()), \
         patch("main.ADMIN_EMAILS", frozenset({"admin@voxorix.test"})), \
         patch("main._is_pro_record", return_value=True):
        r = client.get("/api/v1/billing/status")
    body = r.json()
    assert body["active"] is True
    assert body["admin"] is False
    assert body["plan"] == "pro"
