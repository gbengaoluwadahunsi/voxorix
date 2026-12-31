import { useEffect, useState } from 'react';

const STORAGE_KEY = 'voxorix_cookie_notice_v1';

/** Minimal cookie/storage notice. Voxorix only uses first-party, functional storage (no tracking cookies), so this is a notice, not a consent gate. */
export function CookieBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (!localStorage.getItem(STORAGE_KEY)) setVisible(true);
    } catch {
      // storage blocked; don't show the banner
    }
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // ignore
    }
    setVisible(false);
  };

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="Cookie notice"
      className="no-print fixed inset-x-3 bottom-3 z-40 mx-auto max-w-2xl rounded-2xl border border-white/10 bg-obsidian/95 p-4 shadow-2xl backdrop-blur-md sm:inset-x-6"
    >
      <div className="flex flex-col gap-3 text-xs leading-relaxed text-slate-300 sm:flex-row sm:items-center sm:gap-6">
        <p className="flex-1">
          We store a small amount of first-party data on your device to keep you signed in, remember
          your theme and track that you&apos;ve seen this notice. No third-party tracking cookies.
          See the{' '}
          <a href="/privacy" className="underline hover:text-white">Privacy Policy</a> for details.
        </p>
        <button
          type="button"
          onClick={dismiss}
          className="shrink-0 rounded-lg bg-ink px-4 py-2 text-xs font-semibold text-obsidian hover:opacity-90"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
