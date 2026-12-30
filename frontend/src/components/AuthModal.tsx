import { useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import { loginUser, registerUser, setAuthToken, type AuthUser } from '../lib/api';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
}

export function AuthModal({ open, onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (mode === 'register' && password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setBusy(true);
    const result = mode === 'login' ? await loginUser(email, password) : await registerUser(email, password, name);
    setBusy(false);
    if (!result.ok || !result.token || !result.user) {
      setError(result.error || 'Authentication failed. Please try again.');
      return;
    }
    setAuthToken(result.token);
    setPassword('');
    onSuccess(result.user);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="studio-surface w-full max-w-md rounded-2xl border border-white/10 p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-signal">Voxorix Account</div>
            <h2 className="mt-1 text-xl font-extrabold tracking-tight text-white">
              {mode === 'login' ? 'Sign in to sync sessions' : 'Create your workspace'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Keep every rehearsal, transcript, and delivery metric across devices.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.12] text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 rounded-lg border border-white/[0.1] bg-surface p-1">
          {(['login', 'register'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setError('');
              }}
              className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                mode === m ? 'bg-ink text-obsidian' : 'text-slate-400 hover:text-white'
              }`}
            >
              {m === 'login' ? 'Sign in' : 'Create account'}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="mt-5 space-y-4">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="mb-1.5 block text-xs font-semibold text-white">
                Name
              </label>
              <input
                id="auth-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                className="w-full rounded-lg border border-white/[0.14] bg-surface px-3.5 py-2.5 text-sm text-white outline-none transition-colors focus:border-signal"
                placeholder="Your name"
              />
            </div>
          )}
          <div>
            <label htmlFor="auth-email" className="mb-1.5 block text-xs font-semibold text-white">
              Work email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              className="w-full rounded-lg border border-white/[0.14] bg-surface px-3.5 py-2.5 text-sm text-white outline-none transition-colors focus:border-signal"
              placeholder="you@company.com"
            />
          </div>
          <div>
            <label htmlFor="auth-password" className="mb-1.5 block text-xs font-semibold text-white">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={mode === 'register' ? 8 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              className="w-full rounded-lg border border-white/[0.14] bg-surface px-3.5 py-2.5 text-sm text-white outline-none transition-colors focus:border-signal"
              placeholder={mode === 'register' ? 'At least 8 characters' : 'Your password'}
            />
          </div>

          {error && <p className="text-xs leading-relaxed text-rose-400">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-5 py-3 text-sm font-semibold text-obsidian transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy ? 'Working...' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>
      </div>
    </div>
  );
}
