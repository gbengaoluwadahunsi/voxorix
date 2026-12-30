"""Telegram TinyASR on-device CPU speech-to-text adapter with graceful fallback.

Uses `tinyasr` (https://github.com/dkaraush/tinyasr / TelegramMessenger/TinyASR),
a quantized INT4 Zipformer ASR engine (~30-38 MB per language pack, CPU-only).
"""

from __future__ import annotations

import os
import tempfile
import time
from typing import Any


class TinyAsrAdapter:
    """Lazy-loading wrapper around the optional `tinyasr` Python package."""

    def __init__(self) -> None:
        self.language = os.getenv("TINYASR_LANGUAGE", "en").strip() or "en"
        self.threads = max(1, int(os.getenv("TINYASR_THREADS", "2")))
        self._model: Any = None
        self._available: bool | None = None

    @property
    def is_available(self) -> bool:
        if self._available is not None:
            return self._available
        try:
            import tinyasr  # noqa: F401
            self._available = True
        except Exception:
            self._available = False
        return self._available

    def status(self) -> dict[str, Any]:
        return {
            "engine": "telegram_tinyasr" if self.is_available else "browser_web_speech_fallback",
            "available": self.is_available,
            "language": self.language,
            "threads": self.threads,
            "model_family": "Zipformer INT4 (~35 MB)",
        }

    def _get_model(self) -> Any:
        if self._model is None:
            from tinyasr import Model
            self._model = Model(self.language, threads=self.threads)
        return self._model

    def transcribe_bytes(self, audio_bytes: bytes, suffix: str = ".webm", language: str | None = None) -> dict[str, Any] | None:
        if not self.is_available or not audio_bytes:
            return None

        lang = (language or self.language).strip() or self.language
        started = time.perf_counter()
        tmp_path = ""
        try:
            with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
                tmp.write(audio_bytes)
                tmp_path = tmp.name

            model = self._get_model()
            result = model.transcribe(tmp_path, language=lang)
            words = [
                {
                    "word": getattr(w, "text", ""),
                    "start": getattr(w, "start", 0.0),
                    "end": getattr(w, "end", 0.0),
                }
                for w in (getattr(result, "words", None) or [])
            ]
            return {
                "text": (getattr(result, "text", "") or "").strip(),
                "language": lang,
                "words": words,
                "provider": "telegram_tinyasr",
                "latency_ms": round((time.perf_counter() - started) * 1000, 1),
            }
        except Exception as exc:
            print(f"[tinyasr] transcription error: {exc}")
            return None
        finally:
            if tmp_path and os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except OSError:
                    pass
