"""TTS orchestration.

NeuTTS Mini 1, running on-device (CPU) with three cloned voices. Kept behind a
thin wrapper so main.py doesn't change when NVIDIA Riva Magpie is added for
GPU inference later, and so the browser's speechSynthesis still has a clean
hook if the server returns no audio.
"""

from __future__ import annotations

import logging
from typing import Any

from providers.neutts_adapter import NeuTtsMiniAdapter, PERSONA_VOICES as NEUTTS_VOICES

logger = logging.getLogger("voxorix.tts")


class TtsAdapter:
    """One-stop entry point for the FastAPI endpoint."""

    def __init__(self) -> None:
        self._neutts = NeuTtsMiniAdapter()

    @property
    def is_available(self) -> bool:
        return self._neutts.is_configured

    def status(self) -> dict[str, Any]:
        return {
            "primary": self._neutts.status(),
            "voices": {
                k: {"label": v["label"], "gender": v["gender"]}
                for k, v in NEUTTS_VOICES.items()
            },
        }

    async def synthesize(
        self, text: str, interviewer_id: str = "maya"
    ) -> tuple[bytes | None, str]:
        """Return (audio_bytes, media_type), or (None, "") on failure.

        NeuTTS Mini 1 returns WAV. If it fails (model not loaded, bad text), the
        frontend falls back to the browser's speechSynthesis on its own.
        """
        clean = (text or "").strip()
        if not clean:
            return None, ""
        if self._neutts.is_configured:
            wav = await self._neutts.synthesize_wav(clean, interviewer_id)
            if wav:
                return wav, "audio/wav"
        return None, ""


# Backwards-compatible alias so main.py keeps importing NeuralTtsAdapter.
NeuralTtsAdapter = TtsAdapter
