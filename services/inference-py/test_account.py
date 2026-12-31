"""Account deletion and data export (UK GDPR Art. 17 and Art. 20)."""

from __future__ import annotations

import os
import sys
from pathlib import Path
from unittest.mock import MagicMock, PropertyMock, patch

os.environ.setdefault("NEUTTS_TELEMETRY", "0")
sys.path.insert(0, str(Path(__file__).parent))

from fastapi.testclient import TestClient  # noqa: E402

from main import app, db, billing  # noqa: E402
from providers.billing import StripeBilling  # noqa: E402

client = TestClient(app)


def _mock_user(password_hash: str = "unused") -> dict:
    return {
        "id": 42,
        "email": "user@example.com",
        "name": "Test User",
        "password_hash": password_hash,
        "created_at": "2027-01-01T00:00:00Z",
        "email_verified": True,
        "email_verified_at": "2027-01-01T00:00:00Z",
    }


def test_delete_account_requires_bearer_token():
    r = client.post("/api/v1/auth/delete-account", json={"password": "x", "confirm": "DELETE"})
    assert r.status_code == 401


def test_export_data_requires_bearer_token():
    r = client.get("/api/v1/auth/export-data")
    assert r.status_code == 401


def test_delete_account_requires_literal_confirm_string():
    fake_hash = "scrypt$1$1$1$c2FsdA$aGFzaA"
    with patch("main._require_user", return_value=_mock_user(fake_hash)), \
         patch("main.verify_password", return_value=True):
        r = client.post(
            "/api/v1/auth/delete-account",
            json={"password": "pw", "confirm": "yes"},
            headers={"authorization": "Bearer x"},
        )
    assert r.status_code == 400
    assert "DELETE" in r.json()["detail"]


def test_delete_account_rejects_wrong_password():
    with patch("main._require_user", return_value=_mock_user("bad-hash")), \
         patch("main.verify_password", return_value=False):
        r = client.post(
            "/api/v1/auth/delete-account",
            json={"password": "wrong", "confirm": "DELETE"},
            headers={"authorization": "Bearer x"},
        )
    assert r.status_code == 401
    assert "incorrect" in r.json()["detail"].lower()


def test_delete_account_cancels_stripe_subscription_and_deletes_data():
    with patch("main._require_user", return_value=_mock_user()), \
         patch("main.verify_password", return_value=True), \
         patch.object(StripeBilling, "is_configured", new_callable=PropertyMock, return_value=True), \
         patch.object(db, "get_billing", return_value={"stripe_subscription_id": "sub_123"}), \
         patch.object(billing, "cancel_subscription_now", return_value=True) as cancel, \
         patch.object(db, "delete_user_and_data", return_value=True) as drop:
        r = client.post(
            "/api/v1/auth/delete-account",
            json={"password": "pw", "confirm": "DELETE"},
            headers={"authorization": "Bearer x"},
        )
    assert r.status_code == 200
    assert r.json() == {"ok": True}
    cancel.assert_called_once_with("sub_123")
    drop.assert_called_once_with(42)


def test_delete_account_still_deletes_when_stripe_cancel_fails():
    """A Stripe hiccup must not block a GDPR delete."""
    with patch("main._require_user", return_value=_mock_user()), \
         patch("main.verify_password", return_value=True), \
         patch.object(StripeBilling, "is_configured", new_callable=PropertyMock, return_value=True), \
         patch.object(db, "get_billing", return_value={"stripe_subscription_id": "sub_123"}), \
         patch.object(billing, "cancel_subscription_now", return_value=False), \
         patch.object(db, "delete_user_and_data", return_value=True) as drop:
        r = client.post(
            "/api/v1/auth/delete-account",
            json={"password": "pw", "confirm": "DELETE"},
            headers={"authorization": "Bearer x"},
        )
    assert r.status_code == 200
    drop.assert_called_once_with(42)


def test_export_data_returns_user_payload():
    payload = {
        "user": {"id": 42, "email": "user@example.com", "name": "Test User"},
        "sessions": [{"session_id": "s1", "role_title": "AE"}],
        "evaluations": [{"session_id": "s1", "question_id": 1, "score": 80}],
        "billing": {"status": "active"},
    }
    with patch("main._require_user", return_value=_mock_user()), \
         patch.object(db, "export_user_data", return_value=payload):
        r = client.get("/api/v1/auth/export-data", headers={"authorization": "Bearer x"})
    assert r.status_code == 200
    body = r.json()
    assert body["user"]["email"] == "user@example.com"
    assert len(body["sessions"]) == 1
    assert body["evaluations"][0]["score"] == 80
