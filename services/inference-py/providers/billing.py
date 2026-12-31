"""Stripe subscription billing for Voxorix Pro Pilot access."""

from __future__ import annotations

import logging
import os
from datetime import datetime, timezone
from typing import Any

import stripe

logger = logging.getLogger("voxorix.billing")

ACTIVE_SUBSCRIPTION_STATUSES = {"active", "trialing"}


def _as_dict(obj: Any) -> dict[str, Any]:
    if isinstance(obj, dict):
        return obj
    to_dict = getattr(obj, "to_dict", None)
    if callable(to_dict):
        try:
            return to_dict()
        except Exception:
            return {}
    return {}


def _int_or_none(value: Any) -> int | None:
    try:
        if value is None or value == "":
            return None
        return int(value)
    except (TypeError, ValueError):
        return None


def _to_datetime(value: Any) -> datetime | None:
    ts = _int_or_none(value)
    if not ts:
        return None
    try:
        return datetime.fromtimestamp(ts, tz=timezone.utc)
    except (OverflowError, OSError, ValueError):
        return None


def subscription_snapshot(subscription: Any) -> dict[str, Any]:
    data = _as_dict(subscription)
    metadata = data.get("metadata") or {}
    customer = data.get("customer")
    if isinstance(customer, dict):
        customer = customer.get("id")

    items = data.get("items") or {}
    item_rows = items.get("data") if isinstance(items, dict) else None
    price_id = None
    period_end = data.get("current_period_end")
    if isinstance(item_rows, list) and item_rows:
        first = item_rows[0] or {}
        price = first.get("price") or {}
        if isinstance(price, dict):
            price_id = price.get("id")
        if not period_end:
            ends = [
                _int_or_none(item.get("current_period_end"))
                for item in item_rows
                if isinstance(item, dict)
            ]
            ends = [end for end in ends if end]
            if ends:
                period_end = max(ends)
    if not price_id:
        plan = data.get("plan") or {}
        if isinstance(plan, dict):
            price_id = plan.get("id")

    return {
        "user_id": _int_or_none(metadata.get("user_id")),
        "customer_id": customer,
        "subscription_id": data.get("id"),
        "status": data.get("status") or "inactive",
        "price_id": price_id,
        "current_period_end": _to_datetime(period_end),
    }


class StripeBilling:
    def __init__(self) -> None:
        self.secret_key = os.getenv("STRIPE_SECRET_KEY", "").strip()
        self.webhook_secret = os.getenv("STRIPE_WEBHOOK_SECRET", "").strip()
        self.price_id = os.getenv("STRIPE_PRICE_ID", "").strip()
        self.price_label = os.getenv("STRIPE_PRICE_LABEL", "$29 / month").strip() or "$29 / month"
        self.plan_name = os.getenv("STRIPE_PLAN_NAME", "Pro Pilot").strip() or "Pro Pilot"
        app_base_url = os.getenv("APP_BASE_URL", "https://voxorix.com").strip().rstrip("/")
        self.success_url = os.getenv(
            "STRIPE_SUCCESS_URL",
            f"{app_base_url}/billing?checkout=success&session_id={{CHECKOUT_SESSION_ID}}",
        ).strip()
        self.cancel_url = os.getenv(
            "STRIPE_CANCEL_URL",
            f"{app_base_url}/billing?checkout=cancel",
        ).strip()
        self.portal_return_url = os.getenv(
            "STRIPE_PORTAL_RETURN_URL",
            f"{app_base_url}/studio",
        ).strip()
        self._enforce_flag = os.getenv("VOXORIX_BILLING_ENFORCE", "false").strip().lower() in {
            "1",
            "true",
            "yes",
            "on",
        }
        if self.secret_key:
            stripe.api_key = self.secret_key

    @property
    def is_configured(self) -> bool:
        return bool(self.secret_key and self.price_id)

    @property
    def is_webhook_configured(self) -> bool:
        return bool(self.secret_key and self.webhook_secret)

    @property
    def enforce(self) -> bool:
        return bool(self.is_configured and self._enforce_flag)

    def status(self) -> dict[str, Any]:
        return {
            "provider": "stripe",
            "configured": self.is_configured,
            "webhook_configured": self.is_webhook_configured,
            "enforce": self.enforce,
            "price_label": self.price_label,
            "plan_name": self.plan_name,
        }

    def create_checkout_url(self, user: dict[str, Any], customer_id: str | None = None) -> str:
        if not self.is_configured:
            raise RuntimeError("Stripe billing is not configured")
        params: dict[str, Any] = {
            "mode": "subscription",
            "line_items": [{"price": self.price_id, "quantity": 1}],
            "success_url": self.success_url,
            "cancel_url": self.cancel_url,
            "client_reference_id": str(user["id"]),
            "metadata": {"user_id": str(user["id"]), "email": user.get("email", "")},
            "subscription_data": {"metadata": {"user_id": str(user["id"])}},
            "allow_promotion_codes": True,
        }
        if customer_id:
            params["customer"] = customer_id
        else:
            params["customer_email"] = user["email"]
        session = stripe.checkout.Session.create(**params)
        url = getattr(session, "url", None)
        if not url:
            url = _as_dict(session).get("url")
        if not url:
            raise RuntimeError("Stripe did not return a checkout URL")
        return str(url)

    def create_portal_url(self, customer_id: str) -> str:
        if not self.secret_key:
            raise RuntimeError("Stripe billing is not configured")
        session = stripe.billing_portal.Session.create(
            customer=customer_id,
            return_url=self.portal_return_url,
        )
        url = getattr(session, "url", None)
        if not url:
            url = _as_dict(session).get("url")
        if not url:
            raise RuntimeError("Stripe did not return a portal URL")
        return str(url)

    def construct_event(self, payload: bytes, signature: str) -> Any:
        if not self.webhook_secret:
            raise RuntimeError("Stripe webhook secret is not configured")
        return stripe.Webhook.construct_event(payload, signature, self.webhook_secret)

    def retrieve_subscription_snapshot(self, subscription_id: str) -> dict[str, Any] | None:
        try:
            subscription = stripe.Subscription.retrieve(subscription_id)
            return subscription_snapshot(subscription)
        except Exception:
            logger.exception("failed to retrieve Stripe subscription %s", subscription_id)
            return None

    def cancel_subscription_now(self, subscription_id: str) -> bool:
        """Cancel immediately (not at period end). Used when the user deletes their account."""
        if not subscription_id:
            return True
        try:
            stripe.Subscription.delete(subscription_id)
            return True
        except Exception:
            logger.exception("failed to cancel Stripe subscription %s", subscription_id)
            return False
