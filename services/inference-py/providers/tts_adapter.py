"""Neural Text-to-Speech adapter using edge-tts with gender-matched Multilingual HD voices.

Clean adapter interface so the backend can swap to CosyVoice 2, Fish Speech,
or NVIDIA Riva Magpie on GPU infrastructure with zero frontend changes.
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from typing import Any


PERSONA_VOICES: dict[str, dict[str, str]] = {
    "maya": {
        "voice": "en-US-AvaMultilingualNeural",
        "gender": "female",
        "label": "Maya Lin (Warm US Female HD)",
        "rate": "+2%",
    },
    "jonas": {
        "voice": "en-US-AndrewMultilingualNeural",
        "gender": "male",
        "label": "Jonas Becker (Confident US Male HD)",
        "rate": "+0%",
    },
    "amina": {
        "voice": "en-GB-SoniaNeural",
        "gender": "female",
        "label": "Sophia Patel (Poised UK Female)",
        "rate": "+2%",
    },
}


class NeuralTtsAdapter:
    """Async edge-tts synthesizer with streaming MP3 output and per-persona voices."""

    def __init__(self) -> None:
        self._available: bool | None = None

    @property
    def is_available(self) -> bool:
        if self._available is not None:
            return self._available
        try:
            import edge_tts  # noqa: F401
            self._available = True
        except Exception:
            self._available = False
        return self._available

    def status(self) -> dict[str, Any]:
        return {
            "engine": "neural_edge_tts_hd" if self.is_available else "browser_synthesis_fallback",
            "available": self.is_available,
            "voices": {k: {"voice": v["voice"], "gender": v["gender"]} for k, v in PERSONA_VOICES.items()},
        }

    def voice_for(self, interviewer_id: str) -> dict[str, str]:
        return PERSONA_VOICES.get((interviewer_id or "maya").lower(), PERSONA_VOICES["maya"])

    async def stream_mp3(self, text: str, interviewer_id: str = "maya") -> AsyncIterator[bytes]:
        clean = (text or "").strip()
        if not clean or not self.is_available:
            return
        cfg = self.voice_for(interviewer_id)
        try:
            import edge_tts

            communicate = edge_tts.Communicate(
                text=clean,
                voice=cfg["voice"],
                rate=cfg["rate"],
            )
            async for chunk in communicate.stream():
                if chunk.get("type") == "audio" and chunk.get("data"):
                    yield chunk["data"]
        except Exception as exc:
            print(f"[tts_adapter] stream failed: {exc}")

    async def synthesize_mp3(self, text: str, interviewer_id: str = "maya") -> bytes | None:
        chunks = [c async for c in self.stream_mp3(text, interviewer_id=interviewer_id)]
        return b"".join(chunks) if chunks else None
