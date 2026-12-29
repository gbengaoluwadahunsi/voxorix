"""NVIDIA Riva / Audio2Face adapter contracts and capability descriptor."""

from __future__ import annotations

import os
from typing import Any


class RivaPipelineAdapter:
    """Describes the streaming ASR / TTS / Audio2Face pipeline configuration."""

    def __init__(self) -> None:
        self.riva_uri = os.getenv("NVIDIA_RIVA_URI", "").strip()
        self.a2f_uri = os.getenv("NVIDIA_A2F_URI", "").strip()

    def capabilities(self) -> dict[str, Any]:
        return {
            "asr": {
                "engine": "nvidia_riva_parakeet" if self.riva_uri else "browser_web_speech_fallback",
                "configured": bool(self.riva_uri),
                "target_latency_ms": 180,
                "streaming": True,
            },
            "tts": {
                "engine": "nvidia_riva_magpie" if self.riva_uri else "browser_synthesis_fallback",
                "configured": bool(self.riva_uri),
                "target_latency_ms": 220,
                "streaming": True,
            },
            "avatar": {
                "engine": "nvidia_audio2face_ace" if self.a2f_uri else "audio_reactive_canvas",
                "configured": bool(self.a2f_uri),
                "target_fps": 60,
                "blendshapes": bool(self.a2f_uri),
            },
        }
