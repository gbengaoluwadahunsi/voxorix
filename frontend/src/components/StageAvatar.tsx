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
    <div className="stage-frame relative overflow-hidden rounded-xl">
      <div className="relative">
        <img
          src={interviewer.avatar}
          alt={interviewer.name}
          className="aspect-[16/10] w-full object-cover object-top sm:aspect-[4/3]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090c12] via-[#090c12]/15 to-[#090c12]/40" />

        {/* Top broadcast status bar */}
        <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 p-3.5 sm:p-4">
          <div className="inline-flex items-center gap-2 rounded-md bg-black/50 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-200 backdrop-blur-md">
            <Radio
              className={`h-3 w-3 ${
                isListening ? 'text-rose-400' : isSpeaking ? 'text-emerald-400' : 'text-slate-400'
              }`}
            />
            {isListening ? 'Listening' : isSpeaking ? 'Speaking' : 'On Air'}
          </div>
          <div className="rounded-md bg-black/50 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-slate-300 backdrop-blur-md">
            {providerLabel}
          </div>
        </div>

        {/* Bottom nameplate + live waveform */}
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 sm:p-5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold tracking-tight text-white sm:text-xl">{interviewer.name}</h2>
              {isSpeaking && <Volume2 className="h-4 w-4 text-emerald-400" />}
            </div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-300">
              {interviewer.title} · {interviewer.style}
            </p>
          </div>
          <div className="w-24 shrink-0 sm:w-32">
            <Waveform
              active={isSpeaking || isListening}
              color={isListening ? '#FB7185' : '#10E59B'}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
