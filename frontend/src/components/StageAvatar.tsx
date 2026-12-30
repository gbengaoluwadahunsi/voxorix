import { Radio, Volume2 } from 'lucide-react';
import type { Interviewer } from '../lib/models';
import { Waveform } from './Waveform';

interface StageAvatarProps {
  interviewer: Interviewer;
  isSpeaking: boolean;
  isListening: boolean;
  providerLabel: string;
}

export function StageAvatar({ interviewer, isSpeaking, isListening, providerLabel }: StageAvatarProps) {
  return (
    <div className="stage-frame relative overflow-hidden rounded-2xl border border-white/[0.09] bg-surface">
      <div
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage: `url('/assets/interview_bg.png')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/40 to-transparent" />

      <div className="relative flex flex-col items-center px-4 py-6 sm:px-6 sm:py-10">
        <div className="mb-4 flex w-full items-center justify-between gap-2 sm:mb-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-obsidian/70 px-3 py-1 font-mono text-[11px] text-slate-300 backdrop-blur-md">
            <Radio className={`h-3 w-3 ${isListening ? 'text-rose-400' : isSpeaking ? 'text-signal' : 'text-slate-400'}`} />
            {isListening ? 'LISTENING' : isSpeaking ? 'SPEAKING' : 'STANDBY'}
          </div>
          <div className="rounded-full border border-white/[0.1] bg-obsidian/70 px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-slate-400 backdrop-blur-md">
            {providerLabel}
          </div>
        </div>

        <div className="relative flex items-center justify-center">
          {(isSpeaking || isListening) && (
            <div
              className="speaking-ring pointer-events-none absolute -inset-3 rounded-full border-2"
              style={{ borderColor: isListening ? '#FB7185' : interviewer.accent }}
            />
          )}
          <div
            className="h-32 w-32 overflow-hidden rounded-full border-2 bg-obsidian shadow-2xl sm:h-44 sm:w-44 lg:h-52 lg:w-52"
            style={{ borderColor: isSpeaking ? interviewer.accent : 'rgba(255,255,255,0.16)' }}
          >
            <img
              src={interviewer.avatar}
              alt={interviewer.name}
              className="h-full w-full object-cover object-top"
            />
          </div>
        </div>

        <div className="mt-6 text-center">
          <div className="flex items-center justify-center gap-2">
            <h2 className="text-xl font-bold tracking-tight text-white">{interviewer.name}</h2>
            {isSpeaking && <Volume2 className="h-4 w-4 text-signal" />}
          </div>
          <p className="text-sm text-slate-400">
            {interviewer.title} · <span className="text-slate-300">{interviewer.style}</span>
          </p>
        </div>

        <div className="mt-5 flex w-full justify-center">
          <Waveform
            active={isSpeaking || isListening}
            color={isListening ? '#FB7185' : interviewer.accent}
          />
        </div>
      </div>
    </div>
  );
}
