"""Tests for the TTS adapter (NeuTTS Mini 1)."""

from __future__ import annotations

import asyncio
import os
import sys
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock

# Keep telemetry off even if any test accidentally loads the real model.
os.environ.setdefault("NEUTTS_TELEMETRY", "0")

sys.path.insert(0, str(Path(__file__).parent))

from providers.neutts_adapter import NeuTtsMiniAdapter, PERSONA_VOICES  # noqa: E402
from providers.tts_adapter import TtsAdapter  # noqa: E402


def test_persona_voices_cover_all_three():
    assert set(PERSONA_VOICES) == {"maya", "jonas", "sophia"}


def test_voice_mtv_files_exist():
    voices_dir = Path(__file__).parent / "providers" / "voices"
    for persona, cfg in PERSONA_VOICES.items():
        assert (voices_dir / cfg["file"]).is_file(), f"missing voice for {persona}"


def test_voice_key_prefix_avoids_builtin_collisions():
    # NeuTTS ships a built-in German voice called "jonas"; our key must differ.
    assert NeuTtsMiniAdapter._voice_key("jonas") == "vokara_jonas"
    assert NeuTtsMiniAdapter._voice_key("maya") == "vokara_maya"


def test_disabled_adapter_reports_unconfigured():
    adapter = NeuTtsMiniAdapter(enabled=False)
    assert not adapter.is_configured
    assert not adapter.ensure_loaded()


def test_orchestrator_returns_neutts_wav():
    adapter = TtsAdapter()
    adapter._neutts = MagicMock()
    adapter._neutts.is_configured = True
    adapter._neutts.synthesize_wav = AsyncMock(return_value=b"RIFFwavdata")

    audio, mt = asyncio.run(adapter.synthesize("hello", "maya"))
    assert audio == b"RIFFwavdata"
    assert mt == "audio/wav"
    adapter._neutts.synthesize_wav.assert_awaited_once_with("hello", "maya")


def test_orchestrator_returns_empty_when_synthesis_fails():
    adapter = TtsAdapter()
    adapter._neutts = MagicMock()
    adapter._neutts.is_configured = True
    adapter._neutts.synthesize_wav = AsyncMock(return_value=None)

    audio, mt = asyncio.run(adapter.synthesize("hello", "jonas"))
    assert audio is None
    assert mt == ""


def test_orchestrator_returns_empty_on_blank_text():
    adapter = TtsAdapter()
    audio, mt = asyncio.run(adapter.synthesize("  ", "maya"))
    assert audio is None
    assert mt == ""


def test_orchestrator_reports_unavailable_when_neutts_missing():
    adapter = TtsAdapter()
    adapter._neutts = MagicMock()
    adapter._neutts.is_configured = False
    assert not adapter.is_available
