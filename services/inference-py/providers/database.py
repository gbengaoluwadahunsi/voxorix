"""Neon Postgres persistence layer for Voxorix sessions & evaluations.

Automatically activates when DATABASE_URL is configured (e.g. Neon free tier).
Falls back cleanly to in-memory storage when DATABASE_URL is unset.
"""

from __future__ import annotations

import json
import os
from typing import Any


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
        }

    def _connect(self) -> Any:
        import psycopg
        return psycopg.connect(self.database_url, autocommit=True)

    def init_schema(self) -> bool:
        if not self.is_configured:
            return False
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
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
            self._ready = True
            return True
        except Exception as exc:
            print(f"[neon_db] schema init failed: {exc}")
            return False

    def save_session(self, session: dict[str, Any]) -> bool:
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
                            (session_id, role_title, track, difficulty, mode, style, company_name, questions_json)
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s::jsonb)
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
                        ),
                    )
            return True
        except Exception as exc:
            print(f"[neon_db] save_session failed: {exc}")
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
                             follow_up_question, provider, model, latency_ms)
                        VALUES (%s, %s, %s, %s, %s, %s::jsonb, %s, %s, %s, %s, %s, %s, %s);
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
                        ),
                    )
            return True
        except Exception as exc:
            print(f"[neon_db] save_evaluation failed: {exc}")
            return False

    def list_recent_sessions(self, limit: int = 20) -> list[dict[str, Any]]:
        if not self.is_configured:
            return []
        if not self._ready:
            self.init_schema()
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT s.session_id, s.role_title, s.track, s.company_name,
                               s.created_at,
                               COUNT(e.id) AS answered,
                               COALESCE(ROUND(AVG(e.score)), 0) AS avg_score
                        FROM voxorix_sessions s
                        LEFT JOIN voxorix_evaluations e ON e.session_id = s.session_id
                        GROUP BY s.session_id
                        ORDER BY s.created_at DESC
                        LIMIT %s;
                        """,
                        (limit,),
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
                }
                for r in rows
            ]
        except Exception as exc:
            print(f"[neon_db] list_recent_sessions failed: {exc}")
            return []
