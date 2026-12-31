import { useEffect, useState } from 'react';
import { ArrowLeft, Check, CreditCard, Loader2, ShieldCheck } from 'lucide-react';
import {
  createBillingPortalSession,
  createCheckoutSession,
  type AuthUser,
  type BillingStatus,
} from '../lib/api';

interface BillingProps {
  user: AuthUser | null;
  billing: BillingStatus | null;
  onSignIn: () => void;
  onRefresh: () => Promise<void>;
  onBack: () => void;
}

const STARTER_FEATURES = [
  '2 practice sessions per week',
  '1-on-1 single interviewer (3-question quick rooms)',
  'Overall readiness score only (no 5-axis rubric)',
  'Local session history on this device',
];

const PRO_FEATURES = [
  'Unlimited sessions & 5-question deep rooms',
  'Live 3-person panel with spoken follow-ups',
  'Full 5-axis STAR rubric, coaching & STAR rewrites',
  'WPM pace, filler-word & pause delivery analytics',
  'PDF and DOCX resume or JD tailoring',
  'Neon cloud history synced across devices',
];

export function Billing({ user, billing, onSignIn, onRefresh, onBack }: BillingProps) {
  const [busy, setBusy] = useState<'checkout' | 'portal' | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const checkoutState = new URLSearchParams(window.location.search).get('checkout');

  useEffect(() => {
    if (!checkoutState) return;
    void onRefresh();
  }, [checkoutState, onRefresh]);

  useEffect(() => {
    if (checkoutState !== 'success' || !user || billing?.active) return;
    let attempts = 0;
    const id = window.setInterval(() => {
      attempts += 1;
      void onRefresh();
      if (attempts >= 6) window.clearInterval(id);
    }, 2500);
    return () => window.clearInterval(id);
  }, [checkoutState, user, billing?.active, onRefresh]);

  const startCheckout = async () => {
    setError('');
    if (!user) {
      onSignIn();
      return;
    }
    setBusy('checkout');
    const result = await createCheckoutSession();
    setBusy(null);
    if (!result.ok || !result.url) {
      setError(result.error || 'Could not start checkout. Please try again.');
      return;
    }
    window.location.assign(result.url);
  };

  const openPortal = async () => {
    setError('');
    setBusy('portal');
    const result = await createBillingPortalSession();
    setBusy(null);
    if (!result.ok || !result.url) {
      setError(result.error || 'Could not open the billing portal. Please try again.');
      return;
    }
    window.location.assign(result.url);
  };

  const refresh = async () => {
    setRefreshing(true);
    await onRefresh();
    setRefreshing(false);
  };

  const configured = Boolean(billing?.configured);
  const active = Boolean(billing?.active);
  const planName = billing?.plan_name || 'Pro Pilot';
  const priceLabel = billing?.price_label || '$29 / month';

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <button
        type="button"
        onClick={onBack}
        className="mb-6 inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition-colors hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to studio
      </button>

      <div className="border-b border-white/[0.09] pb-7">
        <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-signal">Pricing</div>
        <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.03em] text-white sm:text-5xl">
          Serious rooms,{' '}
          <span className="font-serif font-normal italic text-signal">priced simply.</span>
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-400">
          Start free on this device, or unlock spoken follow-ups, live delivery analytics, resume tailoring, and
          cloud history with {planName}.
        </p>
      </div>

      {checkoutState === 'success' && (
        <div className="mt-6 rounded-lg border border-signal/40 bg-signal/10 px-4 py-3 text-xs text-slate-200">
          {active
            ? `${planName} is active. Your next room is unlocked.`
            : 'Payment received. Confirming your subscription with Stripe...'}
          {!active && <Loader2 className="ml-2 inline h-3.5 w-3.5 animate-spin text-signal" />}
        </div>
      )}
      {checkoutState === 'cancel' && (
        <div className="mt-6 rounded-lg border border-white/[0.12] bg-surface px-4 py-3 text-xs text-slate-300">
          Checkout was canceled. You can upgrade whenever you are ready.
        </div>
      )}
      {error && (
        <div className="mt-6 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}
      {billing?.configured && billing.enforce && !active && (
        <div className="mt-6 rounded-lg border border-white/[0.12] bg-surface px-4 py-3 text-xs text-slate-300">
          {user
            ? `You're on Starter — 2 Supportive-style 1-on-1 sessions a week, free forever. ${planName} unlocks the full panel, Balanced and Challenging styles, 5-axis rubric, and unlimited sessions.`
            : `Sign in to start on Starter for free (2 sessions a week), or activate ${planName} for the full panel and unlimited sessions.`}
        </div>
      )}
      {billing && !billing.configured && (
        <div className="mt-6 rounded-lg border border-white/[0.12] bg-surface px-4 py-3 text-xs text-slate-400">
          Checkout is not connected on this deployment yet.
        </div>
      )}

      <div className="mt-8 grid gap-5 md:grid-cols-2">
        <section className="studio-surface flex flex-col rounded-2xl p-6">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">Starter</div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-serif text-4xl text-white">$0</span>
            <span className="text-xs text-slate-400">forever</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            Try Voxorix on this device with basic 1-on-1 practice.
          </p>
          <ul className="mt-6 flex-1 space-y-3 border-t border-white/[0.08] pt-5">
            {STARTER_FEATURES.map((feature) => (
              <li key={feature} className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-300">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
          <div className="mt-7">
            {user ? (
              <div className="inline-flex w-full items-center justify-center rounded-lg border border-white/[0.12] px-4 py-3 text-xs font-semibold text-slate-300">
                {active ? 'Included with your plan' : 'Current plan'}
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex w-full items-center justify-center rounded-lg border border-white/[0.14] px-4 py-3 text-xs font-semibold text-white transition-colors hover:border-white/30"
              >
                Create free account
              </button>
            )}
          </div>
        </section>

        <section className="studio-surface relative flex flex-col rounded-2xl border-signal/40 p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-signal">{planName}</div>
            {active && (
              <span className="inline-flex items-center gap-1 rounded-full border border-signal/40 bg-signal/10 px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider text-signal">
                <ShieldCheck className="h-3 w-3" />
                Active
              </span>
            )}
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-serif text-4xl text-white">{priceLabel}</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            Full live panel with spoken follow-ups, delivery analytics, and synced history.
          </p>
          <ul className="mt-6 flex-1 space-y-3 border-t border-white/[0.08] pt-5">
            {PRO_FEATURES.map((feature) => (
              <li key={feature} className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-300">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-signal" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>

          <div className="mt-7 space-y-2.5">
            {!configured ? (
              <button
                type="button"
                disabled
                className="inline-flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-lg bg-ink px-4 py-3 text-xs font-semibold text-obsidian opacity-40"
              >
                <CreditCard className="h-4 w-4" />
                Upgrade unavailable
              </button>
            ) : active ? (
              <>
                <button
                  type="button"
                  disabled={busy === 'portal' || !billing?.has_customer}
                  onClick={() => void openPortal()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-4 py-3 text-xs font-semibold text-obsidian transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {busy === 'portal' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CreditCard className="h-4 w-4" />
                  )}
                  Manage subscription
                </button>
                {billing?.current_period_end && (
                  <p className="text-center font-mono text-[10px] uppercase tracking-wider text-slate-500">
                    Current period ends{' '}
                    {new Date(billing.current_period_end).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </p>
                )}
              </>
            ) : (
              <button
                type="button"
                disabled={busy === 'checkout'}
                onClick={() => void startCheckout()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-4 py-3 text-xs font-semibold text-obsidian transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {busy === 'checkout' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CreditCard className="h-4 w-4" />
                )}
                {busy === 'checkout'
                  ? 'Opening checkout...'
                  : user
                    ? `Upgrade to ${planName}`
                    : `Sign in to upgrade`}
              </button>
            )}
            {user && (
              <button
                type="button"
                onClick={() => void refresh()}
                className="mx-auto block text-[11px] font-medium text-slate-400 hover:text-white"
              >
                {refreshing ? 'Refreshing status...' : 'Refresh billing status'}
              </button>
            )}
          </div>
        </section>
      </div>

      <p className="mt-8 text-center text-[11px] leading-relaxed text-slate-500">
        Payments are processed securely by Stripe. Subscriptions renew monthly until canceled.
      </p>
    </div>
  );
}
