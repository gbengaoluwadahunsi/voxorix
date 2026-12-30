import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, KeyRound, Loader2, MailCheck } from 'lucide-react';
import {
  resetPassword,
  setAuthToken,
  verifyEmailToken,
  verifyMagicLink,
  type AuthUser,
} from '../lib/api';

type AuthActionMode = 'verify-email' | 'magic-link' | 'reset-password';

interface AuthActionProps {
  mode: AuthActionMode;
  onAuthenticated: (user: AuthUser) => void;
  onContinue: () => void;
  onSignIn: () => void;
  onHome: () => void;
}

export function AuthAction({ mode, onAuthenticated, onContinue, onSignIn, onHome }: AuthActionProps) {
  const token = new URLSearchParams(window.location.search).get('token') || '';
  const [status, setStatus] = useState<'working' | 'idle' | 'success' | 'error'>(
    mode === 'reset-password' ? (token ? 'idle' : 'error') : 'working'
  );
  const [message, setMessage] = useState(
    mode === 'reset-password' && !token ? 'This reset link is missing its token. Request a new one.' : ''
  );
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const startedKey = useRef('');

  useEffect(() => {
    if (mode === 'reset-password') return;
    const key = `${mode}:${token}`;
    if (startedKey.current === key) return;
    startedKey.current = key;

    const run = async () => {
      if (!token) {
        setStatus('error');
        setMessage(
          mode === 'verify-email'
            ? 'This verification link is missing its token.'
            : 'This sign-in link is missing its token.'
        );
        return;
      }
      const result = mode === 'verify-email' ? await verifyEmailToken(token) : await verifyMagicLink(token);
      if (!result.ok || !result.token || !result.user) {
        setStatus('error');
        setMessage(
          result.error ||
            (mode === 'verify-email'
              ? 'This verification link is invalid or has expired.'
              : 'This sign-in link is invalid or has expired.')
        );
        return;
      }
      setAuthToken(result.token);
      onAuthenticated(result.user);
      setStatus('success');
      setMessage(
        mode === 'verify-email'
          ? 'Your email is verified. You are signed in and cloud sync is ready.'
          : 'Magic link accepted. You are signed in.'
      );
    };
    void run();
  }, [mode, token, onAuthenticated]);

  const submitReset = async (e: FormEvent) => {
    e.preventDefault();
    setMessage('');
    if (password.length < 8) {
      setStatus('error');
      setMessage('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setStatus('error');
      setMessage('Passwords do not match.');
      return;
    }
    setBusy(true);
    const result = await resetPassword(token, password);
    setBusy(false);
    if (!result.ok) {
      setStatus('error');
      setMessage(result.error || 'Could not reset your password. Please request a new link.');
      return;
    }
    setStatus('success');
    setMessage(result.message || 'Your password has been updated. You can now sign in.');
    setPassword('');
    setConfirm('');
  };

  const Icon = mode === 'reset-password' ? KeyRound : mode === 'verify-email' ? MailCheck : MailCheck;

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:py-20">
      <div className="studio-surface rounded-2xl border border-white/10 p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-signal/30 bg-signal/10 text-signal">
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-signal">Voxorix Account</div>
            <h1 className="mt-0.5 text-xl font-extrabold tracking-tight text-white">
              {mode === 'reset-password'
                ? 'Choose a new password'
                : mode === 'verify-email'
                  ? 'Verifying your email'
                  : 'Signing you in'}
            </h1>
          </div>
        </div>

        {status === 'working' && (
          <div className="mt-6 flex items-center gap-3 rounded-lg border border-white/[0.1] bg-surface px-4 py-3 text-xs text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin text-signal" />
            Checking your one-time link...
          </div>
        )}

        {mode === 'reset-password' && status !== 'success' && token && (
          <form onSubmit={submitReset} className="mt-6 space-y-4">
            <div>
              <label htmlFor="reset-password" className="mb-1.5 block text-xs font-semibold text-white">
                New password
              </label>
              <input
                id="reset-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                className="w-full rounded-lg border border-white/[0.14] bg-surface px-3.5 py-2.5 text-sm text-white outline-none transition-colors focus:border-signal"
                placeholder="At least 8 characters"
              />
            </div>
            <div>
              <label htmlFor="reset-confirm" className="mb-1.5 block text-xs font-semibold text-white">
                Confirm password
              </label>
              <input
                id="reset-confirm"
                type="password"
                required
                minLength={8}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                className="w-full rounded-lg border border-white/[0.14] bg-surface px-3.5 py-2.5 text-sm text-white outline-none transition-colors focus:border-signal"
                placeholder="Repeat your new password"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-5 py-3 text-sm font-semibold text-obsidian transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {busy ? 'Updating password...' : 'Update password'}
            </button>
          </form>
        )}

        {status === 'success' && (
          <div className="mt-6 space-y-3">
            <div className="flex items-start gap-2.5 rounded-lg border border-signal/35 bg-signal/10 px-4 py-3 text-xs leading-relaxed text-slate-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-signal" />
              <span>{message}</span>
            </div>
            {mode === 'reset-password' ? (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex w-full items-center justify-center rounded-lg bg-ink px-5 py-3 text-sm font-semibold text-obsidian hover:opacity-90"
              >
                Sign in with your new password
              </button>
            ) : (
              <button
                type="button"
                onClick={onContinue}
                className="inline-flex w-full items-center justify-center rounded-lg bg-ink px-5 py-3 text-sm font-semibold text-obsidian hover:opacity-90"
              >
                Continue to studio
              </button>
            )}
          </div>
        )}

        {status === 'error' && (
          <div className="mt-6 space-y-3">
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs leading-relaxed text-rose-300">
              {message || 'This link is invalid or has expired.'}
            </div>
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex w-full items-center justify-center rounded-lg bg-ink px-5 py-3 text-sm font-semibold text-obsidian hover:opacity-90"
            >
              Back to sign in
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onHome}
          className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition-colors hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Voxorix
        </button>
      </div>
    </div>
  );
}
