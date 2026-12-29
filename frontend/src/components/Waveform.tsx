import { useEffect, useRef } from 'react';

interface WaveformProps {
  active: boolean;
  color?: string;
}

export function Waveform({ active, color = '#10E59B' }: WaveformProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let t = 0;
    const bars = 28;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const gap = w / bars;
      for (let i = 0; i < bars; i++) {
        const wave = active
          ? Math.abs(Math.sin(t * 0.08 + i * 0.42)) * 0.72 + Math.abs(Math.cos(t * 0.13 + i * 0.18)) * 0.25
          : 0.12 + 0.04 * Math.sin(t * 0.03 + i * 0.5);
        const bh = Math.max(4, wave * (h - 6));
        const x = i * gap + gap * 0.25;
        const y = (h - bh) / 2;
        ctx.fillStyle = color;
        ctx.globalAlpha = active ? 0.55 + wave * 0.45 : 0.28;
        ctx.beginPath();
        ctx.roundRect(x, y, Math.max(2, gap * 0.5), bh, 3);
        ctx.fill();
      }
      t += 1;
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [active, color]);

  return <canvas ref={ref} width={220} height={36} className="h-9 w-full max-w-[220px]" aria-hidden="true" />;
}
