"""Transactional email delivery for Voxorix auth flows (Resend or SMTP)."""

from __future__ import annotations

import asyncio
import html
import logging
import os
import smtplib
import ssl
from email.message import EmailMessage
from urllib.parse import quote

import httpx

logger = logging.getLogger("voxorix.email")


class EmailDelivery:
    def __init__(self) -> None:
        self.resend_api_key = os.getenv("RESEND_API_KEY", "").strip()
        self.email_from = os.getenv("EMAIL_FROM", "Voxorix <onboarding@resend.dev>").strip() or "Voxorix <onboarding@resend.dev>"
        self.smtp_host = os.getenv("SMTP_HOST", "").strip()
        self.smtp_port = int(os.getenv("SMTP_PORT", "587") or "587")
        self.smtp_user = os.getenv("SMTP_USER", "").strip()
        self.smtp_password = os.getenv("SMTP_PASSWORD", "").strip()
        self.smtp_from = os.getenv("SMTP_FROM", self.email_from).strip() or self.email_from
        self.smtp_starttls = os.getenv("SMTP_STARTTLS", "true").strip().lower() not in {"0", "false", "no", "off"}
        self.smtp_ssl = os.getenv("SMTP_SSL", "false").strip().lower() in {"1", "true", "yes", "on"}
        self.app_base_url = os.getenv("APP_BASE_URL", "https://voxorix.com").strip().rstrip("/") or "https://voxorix.com"
        self.expose_dev_links = os.getenv("AUTH_EXPOSE_DEV_LINKS", "false").strip().lower() in {
            "1",
            "true",
            "yes",
            "on",
        }

    @property
    def is_configured(self) -> bool:
        return bool(self.resend_api_key or self.smtp_host)

    @property
    def provider(self) -> str:
        if self.resend_api_key:
            return "resend"
        if self.smtp_host:
            return "smtp"
        return "unconfigured"

    def status(self) -> dict[str, object]:
        return {
            "configured": self.is_configured,
            "provider": self.provider,
            "expose_dev_links": self.expose_dev_links,
        }

    def build_link(self, path: str, token: str) -> str:
        return f"{self.app_base_url}{path}?token={quote(token, safe='')}"

    async def send(self, to_email: str, subject: str, html_body: str, text_body: str) -> bool:
        if not self.is_configured:
            return False
        if self.resend_api_key:
            return await self._send_resend(to_email, subject, html_body, text_body)
        return await asyncio.to_thread(self._send_smtp, to_email, subject, html_body, text_body)

    async def _send_resend(self, to_email: str, subject: str, html_body: str, text_body: str) -> bool:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                response = await client.post(
                    "https://api.resend.com/emails",
                    headers={
                        "Authorization": f"Bearer {self.resend_api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "from": self.email_from,
                        "to": [to_email],
                        "subject": subject,
                        "html": html_body,
                        "text": text_body,
                    },
                )
            if 200 <= response.status_code < 300:
                return True
            logger.warning("Resend email failed status=%s body=%s", response.status_code, response.text[:300])
            return False
        except Exception:
            logger.exception("Resend email request failed")
            return False

    def _send_smtp(self, to_email: str, subject: str, html_body: str, text_body: str) -> bool:
        message = EmailMessage()
        message["Subject"] = subject
        message["From"] = self.smtp_from
        message["To"] = to_email
        message.set_content(text_body)
        message.add_alternative(html_body, subtype="html")
        try:
            if self.smtp_ssl:
                with smtplib.SMTP_SSL(
                    self.smtp_host,
                    self.smtp_port,
                    timeout=15,
                    context=ssl.create_default_context(),
                ) as server:
                    if self.smtp_user:
                        server.login(self.smtp_user, self.smtp_password)
                    server.send_message(message)
            else:
                with smtplib.SMTP(self.smtp_host, self.smtp_port, timeout=15) as server:
                    server.ehlo()
                    if self.smtp_starttls:
                        server.starttls(context=ssl.create_default_context())
                        server.ehlo()
                    if self.smtp_user:
                        server.login(self.smtp_user, self.smtp_password)
                    server.send_message(message)
            return True
        except Exception:
            logger.exception("SMTP email send failed")
            return False

    async def send_verification(self, to_email: str, name: str, link: str) -> bool:
        safe_name = html.escape(name or "there")
        safe_link = html.escape(link, quote=True)
        return await self.send(
            to_email,
            "Verify your Voxorix email",
            (
                f"<p>Hi {safe_name},</p>"
                "<p>Confirm your email to secure your Voxorix account and keep cloud history synced.</p>"
                f'<p><a href="{safe_link}">Verify my email</a></p>'
                "<p>This link expires in 24 hours. If you did not create this account, ignore this email.</p>"
            ),
            f"Hi {name or 'there'},\n\nVerify your Voxorix email: {link}\n\nThis link expires in 24 hours.",
        )

    async def send_password_reset(self, to_email: str, name: str, link: str) -> bool:
        safe_name = html.escape(name or "there")
        safe_link = html.escape(link, quote=True)
        return await self.send(
            to_email,
            "Reset your Voxorix password",
            (
                f"<p>Hi {safe_name},</p>"
                "<p>We received a request to reset your Voxorix password.</p>"
                f'<p><a href="{safe_link}">Reset my password</a></p>'
                "<p>This link expires in 30 minutes. If you did not request this, ignore this email.</p>"
            ),
            f"Hi {name or 'there'},\n\nReset your Voxorix password: {link}\n\nThis link expires in 30 minutes.",
        )

    async def send_magic_link(self, to_email: str, name: str, link: str) -> bool:
        safe_name = html.escape(name or "there")
        safe_link = html.escape(link, quote=True)
        return await self.send(
            to_email,
            "Your Voxorix sign-in link",
            (
                f"<p>Hi {safe_name},</p>"
                "<p>Use this link to sign in to Voxorix:</p>"
                f'<p><a href="{safe_link}">Sign in to Voxorix</a></p>'
                "<p>This link expires in 15 minutes and can only be used once.</p>"
            ),
            f"Hi {name or 'there'},\n\nSign in to Voxorix: {link}\n\nThis link expires in 15 minutes and can only be used once.",
        )
