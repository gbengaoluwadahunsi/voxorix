"""Neural Text-to-Speech adapter using edge-tts with gender-matched persona voices.

Clean adapter interface so the backend can swap to CosyVoice 2, Fish Speech,
or NVIDIA Riva Magpie on GPU infrastructure with zero frontend changes.
"""

from __future__ import annotations

from typing import Any


PERSONA_VOICES: dict[str, dict[str, str]] = {
    "maya": {
        "voice": "en-US-AvaNeural",
        "gender": "female",
        "label": "Maya Lin (Warm US Female)",
        "rate": "+0%",
    },
    "jonas": {
        "voice": "en-US-AndrewNeural",
        "gender": "male",
        "label": "Jonas Becker (Confident US Male)",
        "rate": "-2%",
    },
    "amina": {
        "voice": "en-GB-SoniaNeural",
        "gender": "female",
        "label": "Sophia Patel (Poised UK Female)",
        "rate": "+0%",
    },
}


class NeuralTtsAdapter:
    """Async edge-tts synthesizer with per-persona voice mapping."""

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
            "engine": "neural_edge_tts" if self.is_available else "browser_synthesis_fallback",
            "available": self.is_available,
            "voices": {k: {"voice": v["voice"], "gender": v["gender"]} for k, v in PERSONA_VOICES.items()},
        }

    def voice_for(self, interviewer_id: str) -> dict[str, str]:
        return PERSONA_VOICES.get((interviewer_id or "maya").lower(), PERSONA_VOICES["maya"])

    async def synthesize_mp3(self, text: str, interviewer_id: str = "maya") -> bytes | None:
        clean = (text or "").strip()
        if not clean or not self.is_available:
            return None

        cfg = self.voice_for(interviewer_id)
        try:
            import edge_tts

            communicate = edge_tts.Communicate(
                text=clean,
                voice=cfg["voice"],
                rate=cfg["rate"],
            )
            chunks: list[bytes] = []
            async for chunk in communicate.stream():
                if chunk.get("type") == "audio":
                    chunks.append(chunk["data"])
            return b"".join(chunks) if chunks else None
        except Exception as exc:
            print(f"[tts_adapter] synthesis failed: {exc}")
            return None
