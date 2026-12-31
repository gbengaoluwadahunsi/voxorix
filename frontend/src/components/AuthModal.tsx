import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, ExternalLink, Loader2, X } from 'lucide-react';
import {
  loginUser,
  registerUser,
  requestMagicLink,
  requestPasswordReset,
  setAuthToken,
  type AuthUser,
} from '../lib/api';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
}

type AuthMode = 'login' | 'register' | 'forgot' | 'magic';

const TITLES: Record<AuthMode, string> = {
  login: 'Sign in to sync sessions',
  register: 'Create your workspace',
  forgot: 'Reset your password',
  magic: 'Sign in with a magic link',
};

const SUBTITLES: Record<AuthMode, string> = {
  login: 'Keep every rehearsal, transcript, and delivery metric across devices.',
  register: 'Keep every rehearsal, transcript, and delivery metric across devices.',
  forgot: 'Enter your account email and we will send a one-time reset link.',
  magic: 'We will email you a one-time link that signs you in without a password.',
};

export function AuthModal({ open, onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [devLink, setDevLink] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setNotice('');
    setDevLink('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setDevLink('');

    if (mode === 'register' && password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (mode === 'forgot' && !email.trim()) {
      setError('Enter the email tied to your account.');
      return;
    }
    if (mode === 'magic' && !email.trim()) {
      setError('Enter the email you want to sign in with.');
      return;
    }

    setBusy(true);
    if (mode === 'forgot') {
      const result = await requestPasswordReset(email);
      setBusy(false);
      if (!result.ok) {
        setError(result.error || 'Could not send the reset email. Please try again.');
        return;
      }
      setNotice(result.message || 'Check your email for a password reset link.');
      if (result.devLink) setDevLink(result.devLink);
      return;
    }
    if (mode === 'magic') {
      const result = await requestMagicLink(email);
      setBusy(false);
      if (!result.ok) {
        setError(result.error || 'Could not send the magic link. Please try again.');
        return;
      }
      setNotice(result.message || 'Check your email for a one-time sign-in link.');
      if (result.devLink) setDevLink(result.devLink);
      return;
    }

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
            <h2 className="mt-1 text-xl font-extrabold tracking-tight text-white">{TITLES[mode]}</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">{SUBTITLES[mode]}</p>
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
              onClick={() => switchMode(m)}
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

          {(mode === 'login' || mode === 'register') && (
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="auth-password" className="text-xs font-semibold text-white">
                  Password
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-[11px] font-medium text-signal hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'register' ? 8 : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="w-full rounded-lg border border-white/[0.14] bg-surface px-3.5 py-2.5 pr-11 text-sm text-white outline-none transition-colors focus:border-signal"
                  placeholder={mode === 'register' ? 'At least 8 characters' : 'Your password'}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  tabIndex={-1}
                  className="absolute inset-y-0 right-0 flex items-center justify-center px-3 text-slate-400 transition-colors hover:text-white focus:outline-none focus-visible:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => switchMode('magic')}
                  className="mt-2 text-[11px] font-medium text-slate-400 hover:text-white"
                >
                  Sign in with a magic link instead
                </button>
              )}
            </div>
          )}

          {notice && (
            <div className="rounded-lg border border-signal/35 bg-signal/10 px-3 py-2.5 text-xs leading-relaxed text-slate-200">
              {notice}
              {devLink && (
                <a
                  href={devLink}
                  className="mt-2 flex items-center gap-1 font-semibold text-signal hover:underline"
                >
                  Open one-time link
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          )}

          {error && <p className="text-xs leading-relaxed text-rose-400">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-5 py-3 text-sm font-semibold text-obsidian transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy
              ? 'Working...'
              : mode === 'login'
                ? 'Sign in'
                : mode === 'register'
                  ? 'Create account'
                  : mode === 'forgot'
                    ? 'Send reset link'
                    : 'Send magic link'}
          </button>

          {(mode === 'forgot' || mode === 'magic') && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="mx-auto block text-[11px] font-medium text-slate-400 hover:text-white"
            >
              Back to sign in
            </button>
          )}

          {(mode === 'register' || mode === 'login' || mode === 'magic') && (
            <p className="pt-1 text-center text-[10.5px] leading-relaxed text-slate-500">
              By continuing you agree to the{' '}
              <a href="/terms" className="underline hover:text-slate-300">Terms</a>{' '}
              and{' '}
              <a href="/privacy" className="underline hover:text-slate-300">Privacy Policy</a>.
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
