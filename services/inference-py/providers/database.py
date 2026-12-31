"""Neon Postgres persistence layer for Voxorix accounts, sessions & evaluations."""

from __future__ import annotations

import json
import logging
import os
from datetime import datetime, timedelta, timezone
from typing import Any

logger = logging.getLogger("voxorix.db")


class NeonDatabase:
    """Thin psycopg3 wrapper for Neon serverless Postgres."""

    def __init__(self) -> None:
        self.database_url = os.getenv("DATABASE_URL", "").strip()
        self._ready = False

    @property
    def is_configured(self) -> bool:
        return bool(self.database_url)

    def status(self) -> dict[str, Any]:
        return {
            "provider": "neon_postgres" if self.is_configured else "in_memory_fallback",
            "configured": self.is_configured,
            "initialized": self._ready,
            "auth": self.is_configured,
        }

    def _connect(self) -> Any:
        import psycopg

        return psycopg.connect(self.database_url, autocommit=True, connect_timeout=5)

    def init_schema(self) -> bool:
        if not self.is_configured:
            return False
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        CREATE TABLE IF NOT EXISTS voxorix_users (
                            id BIGSERIAL PRIMARY KEY,
                            email TEXT UNIQUE NOT NULL,
                            name TEXT DEFAULT '',
                            password_hash TEXT NOT NULL,
                            created_at TIMESTAMPTZ DEFAULT NOW()
                        );
                        """
                    )
                    cur.execute(
                        """
                        CREATE TABLE IF NOT EXISTS voxorix_auth_tokens (
                            token_hash TEXT PRIMARY KEY,
                            user_id BIGINT NOT NULL REFERENCES voxorix_users(id) ON DELETE CASCADE,
                            expires_at TIMESTAMPTZ NOT NULL,
                            created_at TIMESTAMPTZ DEFAULT NOW()
                        );
                        """
                    )
                    cur.execute(
                        """
                        CREATE INDEX IF NOT EXISTS idx_voxorix_auth_tokens_user
                            ON voxorix_auth_tokens(user_id);
                        """
                    )
                    cur.execute(
                        """
                        ALTER TABLE voxorix_users
                            ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT TRUE;
                        """
                    )
                    cur.execute(
                        """
                        ALTER TABLE voxorix_users
                            ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
                        """
                    )
                    cur.execute(
                        """
                        CREATE TABLE IF NOT EXISTS voxorix_auth_action_tokens (
                            token_hash TEXT PRIMARY KEY,
                            user_id BIGINT NOT NULL REFERENCES voxorix_users(id) ON DELETE CASCADE,
                            purpose TEXT NOT NULL,
                            expires_at TIMESTAMPTZ NOT NULL,
                            used_at TIMESTAMPTZ,
                            created_at TIMESTAMPTZ DEFAULT NOW()
                        );
                        """
                    )
                    cur.execute(
                        """
                        CREATE INDEX IF NOT EXISTS idx_voxorix_auth_action_tokens_user
                            ON voxorix_auth_action_tokens(user_id, purpose);
                        """
                    )
                    cur.execute(
                        """
                        CREATE TABLE IF NOT EXISTS voxorix_sessions (
                            session_id TEXT PRIMARY KEY,
                            role_title TEXT NOT NULL,
                            track TEXT NOT NULL,
                            difficulty TEXT,
                            mode TEXT,
                            style TEXT,
                            company_name TEXT DEFAULT '',
                            questions_json JSONB NOT NULL,
                            created_at TIMESTAMPTZ DEFAULT NOW()
                        );
                        """
                    )
                    cur.execute(
                        """
                        ALTER TABLE voxorix_sessions
                            ADD COLUMN IF NOT EXISTS user_id BIGINT REFERENCES voxorix_users(id) ON DELETE SET NULL;
                        """
                    )
                    cur.execute(
                        """
                        CREATE INDEX IF NOT EXISTS idx_voxorix_sessions_user
                            ON voxorix_sessions(user_id, created_at DESC);
                        """
                    )
                    cur.execute(
                        """
                        CREATE TABLE IF NOT EXISTS voxorix_evaluations (
                            id BIGSERIAL PRIMARY KEY,
                            session_id TEXT NOT NULL,
                            question_id INTEGER NOT NULL,
                            question_text TEXT NOT NULL,
                            transcript TEXT NOT NULL,
                            score INTEGER NOT NULL,
                            dimensions_json JSONB NOT NULL,
                            feedback TEXT,
                            improved_answer TEXT,
                            coaching_message TEXT,
                            follow_up_question TEXT,
                            provider TEXT,
                            model TEXT,
                            latency_ms DOUBLE PRECISION,
                            created_at TIMESTAMPTZ DEFAULT NOW()
                        );
                        """
                    )
                    cur.execute(
                        """
                        ALTER TABLE voxorix_evaluations
                            ADD COLUMN IF NOT EXISTS delivery_json JSONB;
                        """
                    )
                    cur.execute(
                        """
                        CREATE TABLE IF NOT EXISTS voxorix_billing (
                            user_id BIGINT PRIMARY KEY REFERENCES voxorix_users(id) ON DELETE CASCADE,
                            stripe_customer_id TEXT,
                            stripe_subscription_id TEXT,
                            status TEXT NOT NULL DEFAULT 'inactive',
                            price_id TEXT,
                            current_period_end TIMESTAMPTZ,
                            updated_at TIMESTAMPTZ DEFAULT NOW()
                        );
                        """
                    )
                    cur.execute(
                        """
                        CREATE INDEX IF NOT EXISTS idx_voxorix_billing_customer
                            ON voxorix_billing(stripe_customer_id);
                        """
                    )
                    cur.execute(
                        """
                        CREATE INDEX IF NOT EXISTS idx_voxorix_billing_subscription
                            ON voxorix_billing(stripe_subscription_id);
                        """
                    )
            self._ready = True
            return True
        except Exception:
            logger.exception("schema init failed")
            return False

    def create_user(
        self,
        email: str,
        name: str,
        password_hash: str,
        email_verified: bool = False,
    ) -> dict[str, Any] | None:
        if not self.is_configured:
            return None
        if not self._ready:
            self.init_schema()
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO voxorix_users (email, name, password_hash, email_verified, email_verified_at)
                        VALUES (%s, %s, %s, %s, CASE WHEN %s THEN NOW() ELSE NULL END)
                        ON CONFLICT (email) DO NOTHING
                        RETURNING id, email, name, email_verified, created_at;
                        """,
                        (email, name, password_hash, email_verified, email_verified),
                    )
                    row = cur.fetchone()
            if not row:
                return None
            return {
                "id": row[0],
                "email": row[1],
                "name": row[2],
                "email_verified": bool(row[3]),
                "created_at": row[4].isoformat() if row[4] else None,
            }
        except Exception:
            logger.exception("create_user failed")
            return None

    def get_user_by_email(self, email: str) -> dict[str, Any] | None:
        if not self.is_configured:
            return None
        if not self._ready:
            self.init_schema()
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT id, email, name, password_hash, email_verified, email_verified_at, created_at
                        FROM voxorix_users WHERE email = %s;
                        """,
                        (email,),
                    )
                    row = cur.fetchone()
            if not row:
                return None
            return {
                "id": row[0],
                "email": row[1],
                "name": row[2],
                "password_hash": row[3],
                "email_verified": bool(row[4]),
                "email_verified_at": row[5].isoformat() if row[5] else None,
                "created_at": row[6].isoformat() if row[6] else None,
            }
        except Exception:
            logger.exception("get_user_by_email failed")
            return None

    def get_user_by_id(self, user_id: int) -> dict[str, Any] | None:
        if not self.is_configured:
            return None
        if not self._ready:
            self.init_schema()
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT id, email, name, email_verified, email_verified_at, created_at
                        FROM voxorix_users WHERE id = %s;
                        """,
                        (user_id,),
                    )
                    row = cur.fetchone()
            if not row:
                return None
            return {
                "id": row[0],
                "email": row[1],
                "name": row[2],
                "email_verified": bool(row[3]),
                "email_verified_at": row[4].isoformat() if row[4] else None,
                "created_at": row[5].isoformat() if row[5] else None,
            }
        except Exception:
            logger.exception("get_user_by_id failed")
            return None

    def mark_email_verified(self, user_id: int) -> bool:
        if not self.is_configured:
            return False
        if not self._ready:
            self.init_schema()
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        UPDATE voxorix_users
                        SET email_verified = TRUE,
                            email_verified_at = COALESCE(email_verified_at, NOW())
                        WHERE id = %s;
                        """,
                        (user_id,),
                    )
            return True
        except Exception:
            logger.exception("mark_email_verified failed")
            return False

    def update_user_password(self, user_id: int, password_hash: str) -> bool:
        if not self.is_configured:
            return False
        if not self._ready:
            self.init_schema()
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        "UPDATE voxorix_users SET password_hash = %s WHERE id = %s;",
                        (password_hash, user_id),
                    )
                    cur.execute("DELETE FROM voxorix_auth_tokens WHERE user_id = %s;", (user_id,))
            return True
        except Exception:
            logger.exception("update_user_password failed")
            return False

    def create_action_token(
        self,
        user_id: int,
        token_hash: str,
        purpose: str,
        expires_minutes: int,
    ) -> bool:
        if not self.is_configured:
            return False
        if not self._ready:
            self.init_schema()
        expires_at = datetime.now(timezone.utc) + timedelta(minutes=expires_minutes)
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        DELETE FROM voxorix_auth_action_tokens
                        WHERE user_id = %s AND purpose = %s AND used_at IS NULL;
                        """,
                        (user_id, purpose),
                    )
                    cur.execute(
                        """
                        INSERT INTO voxorix_auth_action_tokens
                            (token_hash, user_id, purpose, expires_at)
                        VALUES (%s, %s, %s, %s);
                        """,
                        (token_hash, user_id, purpose, expires_at),
                    )
            return True
        except Exception:
            logger.exception("create_action_token failed")
            return False

    def consume_action_token(self, token_hash: str, purpose: str) -> int | None:
        if not self.is_configured:
            return None
        if not self._ready:
            self.init_schema()
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        UPDATE voxorix_auth_action_tokens
                        SET used_at = NOW()
                        WHERE token_hash = %s
                          AND purpose = %s
                          AND used_at IS NULL
                          AND expires_at > NOW()
                        RETURNING user_id;
                        """,
                        (token_hash, purpose),
                    )
                    row = cur.fetchone()
            if not row:
                return None
            return int(row[0])
        except Exception:
            logger.exception("consume_action_token failed")
            return None

    def create_auth_token(self, user_id: int, token_hash: str, expires_days: int = 30) -> bool:
        if not self.is_configured:
            return False
        if not self._ready:
            self.init_schema()
        expires_at = datetime.now(timezone.utc) + timedelta(days=expires_days)
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        "DELETE FROM voxorix_auth_tokens WHERE user_id = %s AND expires_at < NOW();",
                        (user_id,),
                    )
                    cur.execute(
                        "INSERT INTO voxorix_auth_tokens (token_hash, user_id, expires_at) VALUES (%s, %s, %s);",
                        (token_hash, user_id, expires_at),
                    )
            return True
        except Exception:
            logger.exception("create_auth_token failed")
            return False

    def get_user_by_token_hash(self, token_hash: str) -> dict[str, Any] | None:
        if not self.is_configured:
            return None
        if not self._ready:
            self.init_schema()
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT u.id, u.email, u.name, u.email_verified, u.created_at
                        FROM voxorix_auth_tokens t
                        JOIN voxorix_users u ON u.id = t.user_id
                        WHERE t.token_hash = %s AND t.expires_at > NOW();
                        """,
                        (token_hash,),
                    )
                    row = cur.fetchone()
            if not row:
                return None
            return {
                "id": row[0],
                "email": row[1],
                "name": row[2],
                "email_verified": bool(row[3]),
                "created_at": row[4].isoformat() if row[4] else None,
            }
        except Exception:
            logger.exception("get_user_by_token_hash failed")
            return None

    def delete_auth_token(self, token_hash: str) -> bool:
        if not self.is_configured:
            return False
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute("DELETE FROM voxorix_auth_tokens WHERE token_hash = %s;", (token_hash,))
            return True
        except Exception:
            logger.exception("delete_auth_token failed")
            return False

    def export_user_data(self, user_id: int) -> dict[str, Any] | None:
        """Return every row tied to a user, so they can take their data with them (UK GDPR Art. 20)."""
        if not self.is_configured:
            return None
        if not self._ready:
            self.init_schema()
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT id, email, name, created_at, email_verified, email_verified_at "
                        "FROM voxorix_users WHERE id = %s;",
                        (user_id,),
                    )
                    row = cur.fetchone()
                    if not row:
                        return None
                    user = {
                        "id": row[0],
                        "email": row[1],
                        "name": row[2] or "",
                        "created_at": row[3].isoformat() if row[3] else None,
                        "email_verified": bool(row[4]),
                        "email_verified_at": row[5].isoformat() if row[5] else None,
                    }
                    cur.execute(
                        """
                        SELECT session_id, role_title, track, difficulty, mode, style,
                               company_name, questions_json, created_at
                          FROM voxorix_sessions WHERE user_id = %s
                      ORDER BY created_at DESC;
                        """,
                        (user_id,),
                    )
                    sessions = [
                        {
                            "session_id": r[0],
                            "role_title": r[1],
                            "track": r[2],
                            "difficulty": r[3],
                            "mode": r[4],
                            "style": r[5],
                            "company_name": r[6],
                            "questions": r[7],
                            "created_at": r[8].isoformat() if r[8] else None,
                        }
                        for r in cur.fetchall()
                    ]
                    session_ids = [s["session_id"] for s in sessions]
                    evaluations: list[dict[str, Any]] = []
                    if session_ids:
                        cur.execute(
                            """
                            SELECT session_id, question_id, question_text, transcript, score,
                                   dimensions_json, feedback, improved_answer, coaching_message,
                                   follow_up_question, provider, model, latency_ms,
                                   delivery_json, created_at
                              FROM voxorix_evaluations
                             WHERE session_id = ANY(%s)
                          ORDER BY created_at ASC;
                            """,
                            (session_ids,),
                        )
                        evaluations = [
                            {
                                "session_id": r[0],
                                "question_id": r[1],
                                "question_text": r[2],
                                "transcript": r[3],
                                "score": r[4],
                                "dimensions": r[5],
                                "feedback": r[6],
                                "improved_answer": r[7],
                                "coaching_message": r[8],
                                "follow_up_question": r[9],
                                "provider": r[10],
                                "model": r[11],
                                "latency_ms": r[12],
                                "delivery": r[13],
                                "created_at": r[14].isoformat() if r[14] else None,
                            }
                            for r in cur.fetchall()
                        ]
                    billing = self.get_billing(user_id)
            return {
                "user": user,
                "sessions": sessions,
                "evaluations": evaluations,
                "billing": billing,
            }
        except Exception:
            logger.exception("export_user_data failed for user_id=%s", user_id)
            return None

    def delete_user_and_data(self, user_id: int) -> bool:
        """Hard-delete a user and everything tied to them (UK GDPR Art. 17).

        voxorix_auth_tokens, voxorix_auth_action_tokens and voxorix_billing cascade on user delete.
        Evaluations reference sessions by session_id (no FK), so we remove them first.
        """
        if not self.is_configured:
            return False
        if not self._ready:
            self.init_schema()
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        DELETE FROM voxorix_evaluations
                         WHERE session_id IN (
                               SELECT session_id FROM voxorix_sessions WHERE user_id = %s
                         );
                        """,
                        (user_id,),
                    )
                    cur.execute("DELETE FROM voxorix_sessions WHERE user_id = %s;", (user_id,))
                    cur.execute("DELETE FROM voxorix_users WHERE id = %s;", (user_id,))
            logger.info("deleted user_id=%s and all associated data", user_id)
            return True
        except Exception:
            logger.exception("delete_user_and_data failed for user_id=%s", user_id)
            return False

    def _fetch_billing(self, where_sql: str, params: tuple[Any, ...]) -> dict[str, Any] | None:
        if not self.is_configured:
            return None
        if not self._ready:
            self.init_schema()
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        f"""
                        SELECT user_id, stripe_customer_id, stripe_subscription_id,
                               status, price_id, current_period_end, updated_at
                        FROM voxorix_billing
                        WHERE {where_sql}
                        LIMIT 1;
                        """,
                        params,
                    )
                    row = cur.fetchone()
            if not row:
                return None
            return {
                "user_id": row[0],
                "stripe_customer_id": row[1],
                "stripe_subscription_id": row[2],
                "status": row[3],
                "price_id": row[4],
                "current_period_end": row[5].isoformat() if row[5] else None,
                "updated_at": row[6].isoformat() if row[6] else None,
            }
        except Exception:
            logger.exception("billing lookup failed")
            return None

    def get_billing(self, user_id: int) -> dict[str, Any] | None:
        return self._fetch_billing("user_id = %s", (user_id,))

    def get_billing_by_customer_id(self, customer_id: str) -> dict[str, Any] | None:
        return self._fetch_billing("stripe_customer_id = %s", (customer_id,))

    def get_billing_by_subscription_id(self, subscription_id: str) -> dict[str, Any] | None:
        return self._fetch_billing("stripe_subscription_id = %s", (subscription_id,))

    def upsert_billing(
        self,
        user_id: int,
        *,
        customer_id: str | None = None,
        subscription_id: str | None = None,
        status: str = "inactive",
        price_id: str | None = None,
        current_period_end: datetime | None = None,
    ) -> bool:
        if not self.is_configured:
            return False
        if not self._ready:
            self.init_schema()
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO voxorix_billing
                            (user_id, stripe_customer_id, stripe_subscription_id, status, price_id,
                             current_period_end, updated_at)
                        VALUES (%s, %s, %s, %s, %s, %s, NOW())
                        ON CONFLICT (user_id) DO UPDATE SET
                            stripe_customer_id = COALESCE(EXCLUDED.stripe_customer_id, voxorix_billing.stripe_customer_id),
                            stripe_subscription_id = COALESCE(EXCLUDED.stripe_subscription_id, voxorix_billing.stripe_subscription_id),
                            status = EXCLUDED.status,
                            price_id = COALESCE(EXCLUDED.price_id, voxorix_billing.price_id),
                            current_period_end = COALESCE(EXCLUDED.current_period_end, voxorix_billing.current_period_end),
                            updated_at = NOW();
                        """,
                        (user_id, customer_id, subscription_id, status, price_id, current_period_end),
                    )
            return True
        except Exception:
            logger.exception("upsert_billing failed")
            return False

    def save_session(self, session: dict[str, Any], user_id: int | None = None) -> bool:
        if not self.is_configured:
            return False
        if not self._ready:
            self.init_schema()
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO voxorix_sessions
                            (session_id, role_title, track, difficulty, mode, style, company_name, questions_json, user_id)
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s)
                        ON CONFLICT (session_id) DO NOTHING;
                        """,
                        (
                            session["session_id"],
                            session["role_title"],
                            session["track"],
                            session.get("difficulty", ""),
                            session.get("mode", "PANEL"),
                            session.get("style", "Balanced"),
                            session.get("company_name", ""),
                            json.dumps(session.get("questions", [])),
                            user_id,
                        ),
                    )
            return True
        except Exception:
            logger.exception("save_session failed")
            return False

    def save_evaluation(self, record: dict[str, Any]) -> bool:
        if not self.is_configured:
            return False
        if not self._ready:
            self.init_schema()
        try:
            meta = record.get("inference_meta", {})
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO voxorix_evaluations
                            (session_id, question_id, question_text, transcript, score,
                             dimensions_json, feedback, improved_answer, coaching_message,
                             follow_up_question, provider, model, latency_ms, delivery_json)
                        VALUES (%s, %s, %s, %s, %s, %s::jsonb, %s, %s, %s, %s, %s, %s, %s, %s::jsonb);
                        """,
                        (
                            record.get("session_id", ""),
                            int(record.get("question_id", 1)),
                            record.get("question_text", ""),
                            record.get("transcript", ""),
                            int(record.get("score", 0)),
                            json.dumps(record.get("dimensions", {})),
                            record.get("feedback", ""),
                            record.get("improved_answer", ""),
                            record.get("coaching_message", ""),
                            record.get("follow_up_question", ""),
                            meta.get("provider", ""),
                            meta.get("model", ""),
                            float(meta.get("latency_ms", 0.0)),
                            json.dumps(record.get("delivery")) if record.get("delivery") else None,
                        ),
                    )
            return True
        except Exception:
            logger.exception("save_evaluation failed")
            return False

    def _session_summary_rows(self, where_sql: str, params: tuple[Any, ...], limit: int) -> list[dict[str, Any]]:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    f"""
                    SELECT s.session_id, s.role_title, s.track, s.company_name,
                           s.created_at,
                           COUNT(e.id) AS answered,
                           COALESCE(ROUND(AVG(e.score)), 0) AS avg_score,
                           GREATEST(COALESCE(jsonb_array_length(s.questions_json), 0)::bigint, COUNT(e.id)) AS total
                    FROM voxorix_sessions s
                    LEFT JOIN voxorix_evaluations e ON e.session_id = s.session_id
                    {where_sql}
                    GROUP BY s.session_id
                    ORDER BY s.created_at DESC
                    LIMIT %s;
                    """,
                    (*params, limit),
                )
                rows = cur.fetchall()
        return [
            {
                "session_id": r[0],
                "role_title": r[1],
                "track": r[2],
                "company_name": r[3],
                "created_at": r[4].isoformat() if r[4] else None,
                "answered": int(r[5]),
                "avg_score": int(r[6]),
                "total": int(r[7]),
            }
            for r in rows
        ]

    def list_recent_sessions(self, limit: int = 20) -> list[dict[str, Any]]:
        if not self.is_configured:
            return []
        if not self._ready:
            self.init_schema()
        try:
            return self._session_summary_rows("", (), limit)
        except Exception:
            logger.exception("list_recent_sessions failed")
            return []

    def list_user_sessions(self, user_id: int, limit: int = 25) -> list[dict[str, Any]]:
        if not self.is_configured:
            return []
        if not self._ready:
            self.init_schema()
        try:
            return self._session_summary_rows("WHERE s.user_id = %s", (user_id,), limit)
        except Exception:
            logger.exception("list_user_sessions failed")
            return []

    def count_user_sessions_this_week(self, user_id: int) -> int:
        """Count sessions this user created since the start of the current ISO week (Monday 00:00 UTC)."""
        if not self.is_configured:
            return 0
        if not self._ready:
            self.init_schema()
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT COUNT(*) FROM voxorix_sessions
                         WHERE user_id = %s
                           AND created_at >= DATE_TRUNC('week', NOW() AT TIME ZONE 'UTC');
                        """,
                        (user_id,),
                    )
                    row = cur.fetchone()
            return int(row[0]) if row else 0
        except Exception:
            logger.exception("count_user_sessions_this_week failed for user_id=%s", user_id)
            return 0

    def get_session_detail(self, session_id: str, user_id: int | None = None) -> dict[str, Any] | None:
        if not self.is_configured:
            return None
        if not self._ready:
            self.init_schema()
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    if user_id is None:
                        cur.execute(
                            """
                            SELECT session_id, role_title, track, difficulty, mode, style, company_name,
                                   questions_json, created_at
                            FROM voxorix_sessions
                            WHERE session_id = %s;
                            """,
                            (session_id,),
                        )
                    else:
                        cur.execute(
                            """
                            SELECT session_id, role_title, track, difficulty, mode, style, company_name,
                                   questions_json, created_at
                            FROM voxorix_sessions
                            WHERE session_id = %s AND user_id = %s;
                            """,
                            (session_id, user_id),
                        )
                    srow = cur.fetchone()
                    if not srow:
                        return None
                    cur.execute(
                        """
                        SELECT question_id, question_text, transcript, score, dimensions_json,
                               feedback, improved_answer, coaching_message, follow_up_question,
                               provider, model, latency_ms, delivery_json
                        FROM voxorix_evaluations
                        WHERE session_id = %s
                        ORDER BY id ASC;
                        """,
                        (session_id,),
                    )
                    erows = cur.fetchall()
            return {
                "session_id": srow[0],
                "role_title": srow[1],
                "track": srow[2],
                "difficulty": srow[3],
                "mode": srow[4],
                "style": srow[5],
                "company_name": srow[6],
                "questions": srow[7] or [],
                "created_at": srow[8].isoformat() if srow[8] else None,
                "evaluations": [
                    {
                        "question_id": r[0],
                        "question_text": r[1],
                        "transcript": r[2],
                        "score": int(r[3]),
                        "dimensions": r[4] or {},
                        "feedback": r[5] or "",
                        "improved_answer": r[6] or "",
                        "coaching_message": r[7] or "",
                        "follow_up_question": r[8] or "",
                        "provider": r[9] or "",
                        "model": r[10] or "",
                        "latency_ms": float(r[11] or 0.0),
                        "delivery": r[12],
                    }
                    for r in erows
                ],
            }
        except Exception:
            logger.exception("get_session_detail failed")
            return None
