"""Telegram TinyASR on-device CPU speech-to-text adapter with delivery analytics.

Uses `tinyasr` (https://github.com/dkaraush/tinyasr / TelegramMessenger/TinyASR),
a quantized INT4 Zipformer ASR engine (~30-38 MB per language pack, CPU-only).
Computes speaking pace (WPM), longest pause, and filler-word counts from word timestamps.
"""

from __future__ import annotations

import os
import re
import tempfile
import time
from typing import Any


FILLER_PATTERN = re.compile(r"\b(um|uh|er|ah|like|basically|literally|actually|you know|sort of|kind of)\b", re.IGNORECASE)


def compute_delivery_metrics(text: str, words: list[dict[str, Any]]) -> dict[str, Any]:
    clean = (text or "").strip()
    tokens = [t for t in re.split(r"\s+", clean) if t]
    word_count = len(tokens)

    duration_sec = 0.0
    longest_pause_sec = 0.0
    if words:
        first_start = float(words[0].get("start", 0.0) or 0.0)
        last_end = float(words[-1].get("end", 0.0) or 0.0)
        duration_sec = max(0.0, last_end - first_start)
        for i in range(1, len(words)):
            prev_end = float(words[i - 1].get("end", 0.0) or 0.0)
            curr_start = float(words[i].get("start", 0.0) or 0.0)
            gap = curr_start - prev_end
            if gap > longest_pause_sec:
                longest_pause_sec = gap

    wpm = round((word_count / duration_sec) * 60) if duration_sec >= 1.5 else 0
    found_fillers = [m.group(1).lower() for m in FILLER_PATTERN.finditer(clean)]
    filler_breakdown: dict[str, int] = {}
    for f in found_fillers:
        filler_breakdown[f] = filler_breakdown.get(f, 0) + 1

    return {
        "word_count": word_count,
        "duration_sec": round(duration_sec, 1),
        "wpm": wpm,
        "filler_count": len(found_fillers),
        "fillers": filler_breakdown,
        "longest_pause_sec": round(longest_pause_sec, 1),
    }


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
            text = (getattr(result, "text", "") or "").strip()
            words = [
                {
                    "word": getattr(w, "text", ""),
                    "start": getattr(w, "start", 0.0),
                    "end": getattr(w, "end", 0.0),
                }
                for w in (getattr(result, "words", None) or [])
            ]
            return {
                "text": text,
                "language": lang,
                "words": words,
                "delivery": compute_delivery_metrics(text, words),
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
