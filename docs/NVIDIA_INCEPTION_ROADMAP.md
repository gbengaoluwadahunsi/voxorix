# Voxorix — NVIDIA Inception Technical Narrative & Roadmap

## One-Line Pitch
**Voxorix** is a real-time multimodal AI panel and communication platform built for institutions, revenue teams, and high-stakes verticals—engineered to run on **NVIDIA NIM, Riva, Audio2Face, and NeMo**.

## Four Strategic Differentiators (Beyond Generic Interview Wrappers)
1. **Sub-400ms Multimodal Panel Simulation (Technical Moat)**
   - Live 3-person panel where distinct AI personas hand off, challenge weak claims, and probe tradeoffs in real time using NVIDIA Riva streaming ASR/TTS and Audio2Face lip-synced avatars.
2. **B2B & Institutional Wedge (Business Moat)**
   - Purpose-built tracks for **Enterprise Sales Objection Drills** and **University / Bootcamp Cohort Readiness**—solving consumer job-seeker churn with recurring annual institutional contracts.
3. **High-Stakes Niche Verticals**
   - Dedicated workflows for **Investor Pitch Defense**, **Medical & Legal Oral Boards**, and **Executive Media & Crisis Briefings**.
4. **Calibrated Rubric Models (Data Moat)**
   - Fine-tuning domain-specific scoring models via **NVIDIA NeMo** against calibrated pass/fail benchmarks (`Offer-Ready`, `Competitive`, `Developing`).

## System Architecture
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS (`frontend/`).
- **Edge Gateway**: Go (`services/gateway-go/`) providing high-concurrency proxying, rate limiting, health aggregation, and Server-Sent Events telemetry.
- **Inference Service**: Python FastAPI (`services/inference-py/`) orchestrating NVIDIA NIM, Riva/A2F adapters, and deterministic fallback scoring.
