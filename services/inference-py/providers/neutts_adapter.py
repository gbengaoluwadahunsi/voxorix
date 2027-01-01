"""NeuTTS Mini 1 on-device adapter.

Loads the model lazily so the FastAPI import stays cheap, and runs the
synchronous model in a thread so the async endpoint doesn't block.

Each persona uses one of the cloned voices under ./voices/, encoded by the
model from an openly licensed recording (see voices/ATTRIBUTIONS.md).
"""

from __future__ import annotations

import asyncio
import io
import logging
import os
import threading
import wave
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Any

import numpy as np

logger = logging.getLogger("voxorix.neutts")

_VOICES_DIR = Path(__file__).parent / "voices"

# Persona → cloned voice file + the transcript of the source recording.
PERSONA_VOICES: dict[str, dict[str, str]] = {
    "maya": {
        "file": "maya.mtv",
        "transcript": (
            '"But we have a charming morning after it," she added, desiring to '
            'get rid of the subject; "and storms and sleeplessness are nothing '
            "when they are over."
        ),
        "language": "en",
        "label": "Maya Lin (Warm US Female, cloned)",
        "gender": "female",
    },
    "jonas": {
        "file": "jonas.mtv",
        "transcript": (
            "This clothing, after a certain time, is sold--for nothing is "
            "wasted at the Morgue."
        ),
        "language": "en",
        "label": "Jonas Becker (Confident US Male, cloned)",
        "gender": "male",
    },
    "sophia": {
        "file": "sophia.mtv",
        "transcript": (
            "Six spoons of fresh snow peas, five thick slabs of blue cheese, "
            "and maybe a snack for her brother Bob."
        ),
        "language": "en",
        "label": "Sophia Patel (Poised UK Female, cloned)",
        "gender": "female",
    },
}

# Set these before importing neutts.
os.environ.setdefault("NEUTTS_TELEMETRY", "0")
os.environ.setdefault("DO_NOT_TRACK", "1")
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")


class NeuTtsMiniAdapter:
    """Lazy-loading wrapper around neutts.NeuTTSMini."""

    def __init__(self, *, enabled: bool | None = None) -> None:
        if enabled is None:
            enabled = os.getenv("VOXORIX_NEUTTS_ENABLED", "1") != "0"
        self._enabled = enabled
        self._model: Any = None
        self._lock = threading.Lock()
        self._load_error: str | None = None
        self._loaded_voices: set[str] = set()
        self._load_attempted = False
        self._package_available: bool | None = None

    # ---- introspection used by main.py status endpoint ---------------------

    @property
    def is_configured(self) -> bool:
        """Whether this adapter is meant to be used (feature flag + package)."""
        if not self._enabled:
            return False
        if self._package_available is None:
            try:
                import neutts  # noqa: F401
                self._package_available = True
            except Exception as exc:  # pragma: no cover
                logger.info("neutts package not available: %s", exc)
                self._package_available = False
        return self._package_available

    @property
    def is_available(self) -> bool:
        """Whether the model is actually loaded and ready."""
        return self._model is not None

    def status(self) -> dict[str, Any]:
        return {
            "engine": "neutts_mini_1" if self.is_available else "neutts_mini_1_pending",
            "enabled": self._enabled,
            "package_available": self.is_configured,
            "loaded": self.is_available,
            "load_error": self._load_error,
            "voices": {
                k: {"label": v["label"], "gender": v["gender"]}
                for k, v in PERSONA_VOICES.items()
            },
        }

    # ---- lifecycle ---------------------------------------------------------

    @staticmethod
    def _voice_key(persona: str) -> str:
        # Prefix avoids clashes with NeuTTS's own built-in voices (e.g. "jonas").
        return f"vokara_{persona}"

    def ensure_loaded(self) -> bool:
        """Load the model and voices on first use. Thread-safe. Returns True on success."""
        if self._model is not None:
            return True
        if not self.is_configured:
            return False
        with self._lock:
            if self._model is not None:
                return True
            if self._load_attempted and self._load_error:
                return False
            self._load_attempted = True
            try:
                from neutts import NeuTTSMini

                logger.info("loading NeuTTS Mini 1 (this downloads ~160 MB on first run)")
                model = NeuTTSMini(
                    seed=7,
                    telemetry=False,
                    neural_engine="off",  # CPU only; Core ML needs macOS
                )
                model.warmup()
                for persona, cfg in PERSONA_VOICES.items():
                    voice_path = _VOICES_DIR / cfg["file"]
                    if not voice_path.is_file():
                        logger.warning(
                            "voice file missing for %s: %s", persona, voice_path
                        )
                        continue
                    model.add_voice(
                        self._voice_key(persona),
                        str(voice_path),
                        cfg["transcript"],
                        language=cfg["language"],
                    )
                    self._loaded_voices.add(persona)
                self._model = model
                logger.info(
                    "NeuTTS Mini 1 ready, voices: %s",
                    sorted(self._loaded_voices),
                )
                return True
            except Exception as exc:
                self._load_error = str(exc)
                logger.exception("NeuTTS Mini 1 load failed: %s", exc)
                return False

    # ---- synthesis ---------------------------------------------------------

    def _synthesize_wav(self, text: str, persona: str) -> bytes | None:
        """Synchronous: run on a worker thread via asyncio.to_thread."""
        if not self.ensure_loaded():
            return None
        if persona in self._loaded_voices:
            resolved = persona
        else:
            # Deterministic fallback in the PERSONA_VOICES declaration order
            # (currently maya first) instead of set-iteration order, so an
            # unknown persona never randomly lands on a voice of the wrong
            # gender.
            logger.warning("unknown persona %r, falling back", persona)
            resolved = next(
                (p for p in PERSONA_VOICES if p in self._loaded_voices),
                next(iter(self._loaded_voices)),
            )
        speaker = self._voice_key(resolved)
        try:
            audio = self._model.infer(text, speaker=speaker)
        except Exception as exc:
            logger.warning("NeuTTS synthesis failed: %s", exc)
            return None
        pcm = (np.clip(audio, -1.0, 1.0) * 32767.0).astype(np.int16)
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(self._model.sample_rate)
            w.writeframes(pcm.tobytes())
        return buf.getvalue()

    async def synthesize_wav(self, text: str, interviewer_id: str = "maya") -> bytes | None:
        """Return a complete WAV blob, or None if synthesis failed/unavailable."""
        clean = (text or "").strip()
        if not clean:
            return None
        persona = (interviewer_id or "maya").lower()
        return await asyncio.to_thread(self._synthesize_wav, clean, persona)

    async def stream_wav(
        self, text: str, interviewer_id: str = "maya"
    ) -> AsyncIterator[bytes]:
        """One-shot streaming: yields the whole WAV at once.

        NeuTTS can stream raw audio chunks, but WAV needs the total length in its
        header. For interview lines (~5-10 s, ~0.6 s to generate) a single response
        is simpler and fast enough; proper chunked streaming can land later with a
        container that does not need a length (e.g. Opus in WebM).
        """
        blob = await self.synthesize_wav(text, interviewer_id)
        if blob:
            yield blob
