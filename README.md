# Voxorix — Real-Time AI Interview & Communication Studio

> Rebuilt from `prezzence-web` with a production-oriented **React + TypeScript + Tailwind CSS** frontend, a **Go high-concurrency edge gateway**, and a **FastAPI AI inference engine** ready for **NVIDIA NIM, Riva, Audio2Face/ACE, and NeMo**.

## Architecture

```text
React 18 + Vite + Tailwind (:5173)
          │
          ▼
Go Edge Gateway (:8080)  ── SSE Telemetry (/api/v1/stream/telemetry)
   • Rate limiting           ── Health aggregation (/healthz)
   • Reverse proxy           ── Structured headers
          │
          ▼
FastAPI Inference Engine (:8000)
   • NVIDIA NIM client (OpenAI-compatible build.nvidia.com / TensorRT-LLM)
   • Riva ASR / TTS & Audio2Face adapter contracts
   • 5-dimension STAR rubric scorer + deterministic fallback
```

## Quick Start (Windows PowerShell)

```powershell
# Option 1: Start all three services together
.\start-dev.ps1

# Option 2: Run each service manually
# Terminal 1 — FastAPI
cd services\inference-py
uv run uvicorn main:app --host 127.0.0.1 --port 8000 --reload

# Terminal 2 — Go Gateway
cd services\gateway-go
go run .

# Terminal 3 — React Frontend
cd frontend
npm install
npm run dev
```

## Enabling NVIDIA GPU Microservices

Set these environment variables in `services/inference-py/.env` (or your shell):

```env
NVIDIA_API_KEY=nvapi-...
NVIDIA_NIM_BASE_URL=https://integrate.api.nvidia.com/v1
NVIDIA_NIM_MODEL=nvidia/nemotron-3.5-lightning-30b-a3b
NVIDIA_RIVA_URI=grpc://your-riva-host:50051
NVIDIA_A2F_URI=grpc://your-a2f-host:50051
```

Without API keys, Voxorix runs seamlessly in **hybrid fallback mode** so every flow (Setup → Interview → Evaluation → Report → Stack & GPU Telemetry) works out of the box.

## UI Design Principles Applied

Informed by top-ranked design skills from [skills.sh](https://www.skills.sh):
- `frontend-design` (`anthropics/skills`) — intentional dark studio palette, display + mono typography, zero generic gradients.
- `emil-design-eng` (`emilkowalski/skills`) — crisp `cubic-bezier(0.22, 1, 0.36, 1)` motion, reduced-motion support, audio-reactive waveform cadence.
- `web-design-guidelines` (`vercel-labs/agent-skills`) & `impeccable` (`pbakaus/impeccable`) — tabular numerals, accessible contrast, keyboard focus states, responsive grids.
- `vercel-react-best-practices` / `vercel-composition-patterns` — clean typed modules, memoized callbacks, decoupled view/service boundaries.
