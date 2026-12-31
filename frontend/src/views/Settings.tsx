import { useState } from 'react';
import { AlertTriangle, Download, Loader2, Trash2 } from 'lucide-react';
import type { AuthUser } from '../lib/api';
import { deleteAccount, exportMyData } from '../lib/api';

interface SettingsProps {
  user: AuthUser | null;
  onSignIn: () => void;
  onAccountDeleted: () => void;
}

export function Settings({ user, onSignIn, onAccountDeleted }: SettingsProps) {
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  if (!user) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-16 text-center text-slate-300 sm:px-6">
        <h1 className="text-2xl font-extrabold tracking-tight text-white">Settings</h1>
        <p className="mt-3 text-sm text-slate-400">Sign in to manage your account.</p>
        <button
          type="button"
          onClick={onSignIn}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-ink px-5 py-2.5 text-sm font-semibold text-obsidian hover:opacity-90"
        >
          Sign in
        </button>
      </main>
    );
  }

  const downloadExport = async () => {
    setExporting(true);
    setExportError('');
    const blob = await exportMyData();
    setExporting(false);
    if (!blob) {
      setExportError('Could not generate your data export. Please try again.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voxorix-data-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const submitDelete = async () => {
    if (confirmText.trim() !== 'DELETE') {
      setDeleteError('Type DELETE to confirm.');
      return;
    }
    setDeleting(true);
    setDeleteError('');
    const result = await deleteAccount(password);
    setDeleting(false);
    if (!result.ok) {
      setDeleteError(result.error || 'Could not delete your account.');
      return;
    }
    onAccountDeleted();
  };

  return (
    <main className="mx-auto max-w-2xl px-5 py-10 sm:px-6 sm:py-14">
      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-signal">Account</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white">Settings</h1>
      <p className="mt-2 text-sm text-slate-400">
        Signed in as <span className="text-white">{user.email}</span>.
      </p>

      <section className="mt-10 rounded-2xl border border-white/10 bg-white/[0.02] p-6">
        <h2 className="text-lg font-semibold text-white">Export your data</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          Download a JSON file of your account, every practice session, and every evaluation. This
          covers your right to data portability under UK GDPR.
        </p>
        <button
          type="button"
          onClick={downloadExport}
          disabled={exporting}
          className="mt-4 inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-4 py-2 text-sm font-medium text-white transition-colors hover:border-white/30 hover:bg-white/[0.08] disabled:opacity-60"
        >
          {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          {exporting ? 'Preparing…' : 'Download my data'}
        </button>
        {exportError && <p className="mt-3 text-xs text-rose-400">{exportError}</p>}
      </section>

      <section className="mt-6 rounded-2xl border border-rose-500/20 bg-rose-500/[0.05] p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-white">Delete account</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Permanently remove your account, every session and every evaluation. If you have an
              active subscription, it will be cancelled with Stripe. This cannot be undone.
            </p>
            {!confirmOpen && (
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                className="mt-4 inline-flex items-center gap-2 rounded-lg border border-rose-400/40 bg-rose-500/10 px-4 py-2 text-sm font-medium text-rose-300 transition-colors hover:border-rose-400 hover:bg-rose-500/20"
              >
                <Trash2 className="h-4 w-4" />
                Delete my account
              </button>
            )}
            {confirmOpen && (
              <div className="mt-4 space-y-3 rounded-xl border border-white/10 bg-obsidian/60 p-4">
                <label className="block text-xs font-medium text-slate-300">
                  Confirm your password
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-signal/60"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-300">
                  Type <span className="font-mono text-white">DELETE</span> to confirm
                  <input
                    type="text"
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 font-mono text-sm uppercase tracking-wide text-white outline-none focus:border-rose-400/60"
                  />
                </label>
                {deleteError && <p className="text-xs text-rose-400">{deleteError}</p>}
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmOpen(false);
                      setPassword('');
                      setConfirmText('');
                      setDeleteError('');
                    }}
                    className="rounded-lg px-3 py-2 text-xs font-medium text-slate-400 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={submitDelete}
                    disabled={deleting}
                    className="inline-flex items-center gap-2 rounded-lg bg-rose-500 px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                  >
                    {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {deleting ? 'Deleting…' : 'Delete everything'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
