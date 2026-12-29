import { useEffect, useState } from 'react';
import { Activity, CheckCircle2, Clock, Cpu, Database, Radio, Server } from 'lucide-react';
import { fetchModelStack, type GatewayHealth, type StackLayer } from '../lib/api';

interface ArchitectureProps {
  health: GatewayHealth;
}

const DEFAULT_STACK: StackLayer[] = [
  {
    layer: 'LLM Evaluation & Follow-ups',
    component: 'NVIDIA NIM (Llama 3.3 70B / TensorRT-LLM)',
    env_var: 'NVIDIA_API_KEY',
    active: false,
  },
  {
    layer: 'Streaming ASR & Neural TTS',
    component: 'NVIDIA Riva (Parakeet ASR + Magpie TTS)',
    env_var: 'NVIDIA_RIVA_URI',
    active: false,
  },
  {
    layer: 'Expressive Avatar Rendering',
    component: 'NVIDIA Audio2Face / ACE',
    env_var: 'NVIDIA_A2F_URI',
    active: false,
  },
  {
    layer: 'Rubric Fine-Tuning',
    component: 'NVIDIA NeMo Curator + Customizer',
    env_var: 'NEMO_REGISTRY_URI',
    active: false,
  },
];

export function Architecture({ health }: ArchitectureProps) {
  const [stack, setStack] = useState<StackLayer[]>(DEFAULT_STACK);
  const [sseStats, setSseStats] = useState<{ total_requests?: number; uptime_sec?: number; active_streams?: number } | null>(null);

  useEffect(() => {
    fetchModelStack().then((res) => {
      if (res && res.length) setStack(res);
    });
  }, []);

  useEffect(() => {
    if (!health.online) return;
    const es = new EventSource('/api/v1/stream/telemetry');
    es.onmessage = (evt) => {
      try {
        setSseStats(JSON.parse(evt.data));
      } catch {
        // ignore
      }
    };
    return () => es.close();
  }, [health.online]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-signal">
          System Architecture &amp; NVIDIA Inception Roadmap
        </div>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white">
          Production-oriented Go + FastAPI + GPU stack
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-400">
          Every layer is cleanly decoupled behind adapter interfaces so Voxorix runs immediately in local fallback mode and switches seamlessly to GPU-accelerated NVIDIA microservices via environment variables.
        </p>
      </div>

      {/* Live Service Telemetry */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="glass-panel rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <Server className="h-5 w-5 text-signal" />
            <span
              className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] uppercase ${
                health.online ? 'bg-signal/15 text-signal' : 'bg-white/[0.06] text-slate-400'
              }`}
            >
              {health.online ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>
          <h3 className="mt-4 text-base font-bold text-white">Go Edge Gateway</h3>
          <p className="mt-1 font-mono text-xs text-slate-400">voxorix-gateway-go · :8080</p>
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-white/[0.08] pt-3 font-mono text-[11px] text-slate-300">
            <div>
              <span className="text-slate-500">Requests: </span>
              <span className="tabular-nums">{sseStats?.total_requests ?? health.totalRequests}</span>
            </div>
            <div>
              <span className="text-slate-500">Streams: </span>
              <span className="tabular-nums">{sseStats?.active_streams ?? 0}</span>
            </div>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <Cpu className="h-5 w-5 text-indigoPulse" />
            <span
              className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] uppercase ${
                health.inferenceOnline ? 'bg-signal/15 text-signal' : 'bg-white/[0.06] text-slate-400'
              }`}
            >
              {health.inferenceOnline ? 'ONLINE' : 'FALLBACK'}
            </span>
          </div>
          <h3 className="mt-4 text-base font-bold text-white">FastAPI Inference Engine</h3>
          <p className="mt-1 font-mono text-xs text-slate-400">voxorix-inference-py · :8000</p>
          <div className="mt-4 border-t border-white/[0.08] pt-3 font-mono text-[11px] text-slate-300">
            <span className="text-slate-500">Model: </span>
            {health.activeModel}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <Activity className="h-5 w-5 text-sky-400" />
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-400/10 px-2.5 py-0.5 font-mono text-[10px] uppercase text-sky-300">
              <Radio className="h-3 w-3" />
              SSE Telemetry
            </span>
          </div>
          <h3 className="mt-4 text-base font-bold text-white">Real-Time Pipeline Flow</h3>
          <p className="mt-2 font-mono text-xs leading-relaxed text-slate-400">
            React 18 → Go Edge (:8080) → FastAPI (:8000) → NIM / Riva / ACE
          </p>
          <div className="mt-4 flex items-center gap-1.5 border-t border-white/[0.08] pt-3 font-mono text-[11px] text-slate-300">
            <Database className="h-3.5 w-3.5 text-slate-500" />
            Uptime: {sseStats?.uptime_sec ?? Math.round(health.uptimeSec)}s
          </div>
        </div>
      </div>

      {/* NVIDIA Stack Matrix */}
      <div className="mt-10 glass-panel rounded-3xl p-6 sm:p-8">
        <h2 className="text-xl font-bold text-white">NVIDIA Accelerated Computing Alignment</h2>
        <p className="mt-1 text-sm text-slate-400">
          Set the corresponding environment variables on the FastAPI service to activate each GPU microservice.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {stack.map((item) => (
            <div key={item.layer} className="rounded-2xl border border-white/[0.08] bg-obsidian/70 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-indigoPulse">{item.layer}</div>
                  <div className="mt-1 text-sm font-bold text-white">{item.component}</div>
                </div>
                {item.active ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-signal/15 px-2.5 py-0.5 font-mono text-[10px] text-signal">
                    <CheckCircle2 className="h-3 w-3" /> Active
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-0.5 font-mono text-[10px] text-slate-400">
                    <Clock className="h-3 w-3" /> Adapter Ready
                  </span>
                )}
              </div>
              <div className="mt-3 font-mono text-[11px] text-slate-500">
                Config env: <code className="text-slate-300">{item.env_var}</code>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
