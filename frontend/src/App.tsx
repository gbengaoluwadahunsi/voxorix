import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { CookieBanner } from './components/CookieBanner';
import { Footer } from './components/Footer';
import { Navbar, type Route } from './components/Navbar';
import {
  createRemoteSession,
  fetchBillingStatus,
  fetchGatewayHealth,
  fetchMe,
  fetchPublicSession,
  fetchRemoteSession,
  fetchRemoteSessions,
  logoutUser,
  prefetchTtsAudio,
  resendVerificationEmail,
  type AuthUser,
  type BillingStatus,
  type GatewayHealth,
} from './lib/api';
import { buildLocalQuestions, type EvaluationResult, type QuestionItem, type SessionRecord } from './lib/models';
import { getWeeklySessionUsage, loadSessions, recordWeeklySessionStart, saveSession } from './lib/storage';
import { Landing } from './views/Landing';
import type { SessionConfig } from './views/Setup';

const Architecture = lazy(() => import('./views/Architecture').then((m) => ({ default: m.Architecture })));
const AuthAction = lazy(() => import('./views/AuthAction').then((m) => ({ default: m.AuthAction })));
const Billing = lazy(() => import('./views/Billing').then((m) => ({ default: m.Billing })));
const Dashboard = lazy(() => import('./views/Dashboard').then((m) => ({ default: m.Dashboard })));
const Interview = lazy(() => import('./views/Interview').then((m) => ({ default: m.Interview })));
const Privacy = lazy(() => import('./views/Privacy').then((m) => ({ default: m.Privacy })));
const Report = lazy(() => import('./views/Report').then((m) => ({ default: m.Report })));
const Settings = lazy(() => import('./views/Settings').then((m) => ({ default: m.Settings })));
const Setup = lazy(() => import('./views/Setup').then((m) => ({ default: m.Setup })));
const Terms = lazy(() => import('./views/Terms').then((m) => ({ default: m.Terms })));

const INITIAL_HEALTH: GatewayHealth = {
  online: false,
  gatewayService: 'checking',
  inferenceOnline: false,
  inferenceMode: 'hybrid_fallback',
  activeModel: 'voxorix-star-rubric-v1',
  rivaConfigured: false,
  a2fConfigured: false,
  uptimeSec: 0,
  totalRequests: 0,
};

const ROUTE_PATHS: Record<Route, string> = {
  landing: '/',
  setup: '/setup',
  interview: '/session',
  dashboard: '/studio',
  report: '/report',
  billing: '/billing',
  architecture: '/architecture',
  settings: '/settings',
  privacy: '/privacy',
  terms: '/terms',
  'verify-email': '/verify-email',
  'magic-link': '/magic-link',
  'reset-password': '/reset-password',
};

function routeFromPath(pathname: string): Route {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const match = (Object.entries(ROUTE_PATHS) as Array<[Route, string]>).find(([, p]) => p === clean);
  return match ? match[0] : 'landing';
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => routeFromPath(window.location.pathname));
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem('voxorix_theme_v1') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [initialTrack, setInitialTrack] = useState<string>('sales_enablement');
  const [health, setHealth] = useState<GatewayHealth>(INITIAL_HEALTH);
  const [localSessions, setLocalSessions] = useState<SessionRecord[]>(() => loadSessions());
  const [weeklyUsage, setWeeklyUsage] = useState(() => getWeeklySessionUsage());
  const [cloudSessions, setCloudSessions] = useState<SessionRecord[]>([]);
  const [activeReport, setActiveReport] = useState<SessionRecord | null>(() => loadSessions()[0] || null);
  const [isSharedReport, setIsSharedReport] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [billing, setBilling] = useState<BillingStatus | null>(null);
  const [verificationNotice, setVerificationNotice] = useState('');
  const [verificationDevLink, setVerificationDevLink] = useState('');
  const [resendingVerification, setResendingVerification] = useState(false);
  const sessions = [
    ...localSessions,
    ...cloudSessions.filter((cs) => !localSessions.some((ls) => ls.id === cs.id)),
  ];

  const [activeSession, setActiveSession] = useState<{
    id: string;
    config: SessionConfig;
    questions: QuestionItem[];
  } | null>(null);

  const navigate = useCallback((next: Route) => {
    setRoute(next);
    if (next !== 'report') setIsSharedReport(false);
    const targetPath = ROUTE_PATHS[next] || '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ route: next }, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Load shareable read-only report if ?share=<session_id> is in the URL
  useEffect(() => {
    const shareId = new URLSearchParams(window.location.search).get('share');
    if (!shareId) return;
    let alive = true;
    const localMatch = loadSessions().find((s) => s.id === shareId);
    if (localMatch) {
      setActiveReport(localMatch);
      setIsSharedReport(true);
      setRoute('report');
      return;
    }
    void fetchPublicSession(shareId).then((remote) => {
      if (!alive || !remote) return;
      setActiveReport(remote);
      setIsSharedReport(true);
      setRoute('report');
    });
    return () => {
      alive = false;
    };
  }, []);

  const refreshBilling = useCallback(async () => {
    const next = await fetchBillingStatus();
    setBilling(next);
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(routeFromPath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('voxorix_theme_v1', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    let alive = true;
    const poll = () => {
      fetchGatewayHealth().then((h) => {
        if (alive) setHealth(h);
      });
    };
    poll();
    const id = window.setInterval(poll, 10000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    void refreshBilling();
  }, [refreshBilling]);

  useEffect(() => {
    let alive = true;
    fetchMe().then(async (user) => {
      if (!alive || !user) return;
      setAuthUser(user);
      void refreshBilling();
      const cloud = await fetchRemoteSessions();
      if (alive) setCloudSessions(cloud);
    });
    return () => {
      alive = false;
    };
  }, [refreshBilling]);

  const handleAuthSuccess = useCallback(
    async (user: AuthUser) => {
      setAuthUser(user);
      setVerificationNotice('');
      setVerificationDevLink('');
      const [cloud] = await Promise.all([fetchRemoteSessions(), refreshBilling()]);
      setCloudSessions(cloud);
    },
    [refreshBilling]
  );

  const handleAuthAction = useCallback(
    (user: AuthUser) => {
      void handleAuthSuccess(user);
    },
    [handleAuthSuccess]
  );

  const handleSignOut = useCallback(async () => {
    await logoutUser();
    setAuthUser(null);
    setCloudSessions([]);
    setVerificationNotice('');
    setVerificationDevLink('');
    void refreshBilling();
  }, [refreshBilling]);

  const handleResendVerification = useCallback(async () => {
    setResendingVerification(true);
    const result = await resendVerificationEmail();
    setResendingVerification(false);
    if (!result.ok) {
      setVerificationNotice(result.error || 'Could not send verification email.');
      setVerificationDevLink('');
      return;
    }
    setVerificationNotice(result.message || 'Verification email sent.');
    setVerificationDevLink(result.devLink || '');
  }, []);

  const handleQuickTrack = useCallback(
    (trackId: string) => {
      setInitialTrack(trackId);
      navigate('setup');
    },
    [navigate]
  );

  const isPro = Boolean(billing?.active);

  const handleStartSession = useCallback(
    async (cfg: SessionConfig) => {
      // Free users get 2 Supportive 1-on-1 quick sessions a week; only when the
      // weekly quota is exhausted do we route them to Pricing before the call.
      // The backend is still the source of truth for the actual gate.
      if (!isPro && weeklyUsage.remaining <= 0) {
        navigate('billing');
        return;
      }

      const effectiveCfg: SessionConfig = isPro
        ? cfg
        : { ...cfg, mode: 'SINGLE', length: 'quick', style: 'Supportive' };

      const remoteResult = await createRemoteSession({
        role_title: effectiveCfg.role,
        track: effectiveCfg.track,
        difficulty: effectiveCfg.difficulty,
        length: effectiveCfg.length,
        style: effectiveCfg.style,
        mode: effectiveCfg.mode,
        company_name: effectiveCfg.companyName,
        context: effectiveCfg.context,
      });

      if (!remoteResult.ok && (remoteResult.paymentRequired || remoteResult.authRequired)) {
        void refreshBilling();
        navigate('billing');
        return;
      }

      const remote = remoteResult.ok ? remoteResult.session : undefined;
      const id = remote?.session_id || `vk-local-${Date.now()}`;
      const questions: QuestionItem[] =
        remote?.questions && Array.isArray(remote.questions) && remote.questions.length
          ? remote.questions
          : buildLocalQuestions(
              effectiveCfg.role,
              effectiveCfg.track,
              effectiveCfg.length,
              effectiveCfg.style,
              effectiveCfg.mode,
              effectiveCfg.companyName
            );

      if (!isPro) {
        recordWeeklySessionStart();
        setWeeklyUsage(getWeeklySessionUsage());
      }
      if (questions[0]) {
        prefetchTtsAudio(questions[0].text, questions[0].interviewerId);
      }
      setActiveSession({ id, config: effectiveCfg, questions });
      navigate('interview');
    },
    [billing, isPro, navigate, refreshBilling, weeklyUsage.remaining]
  );

  const handleFinishSession = useCallback(
    (answers: EvaluationResult[], finalQuestions: QuestionItem[]) => {
      if (!activeSession) return;
      const scored = answers.filter((a) => a && a.score > 0);
      const avg = scored.length ? Math.round(scored.reduce((s, a) => s + a.score, 0) / scored.length) : 0;
      const record: SessionRecord = {
        id: activeSession.id,
        role: activeSession.config.role,
        track: activeSession.config.track,
        companyName: activeSession.config.companyName,
        score: avg,
        answered: answers.filter(Boolean).length,
        total: finalQuestions.length,
        date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        questions: finalQuestions,
        answers,
        provider: answers[0]?.provider || 'local_deterministic',
      };
      const updated = saveSession(record);
      setLocalSessions(updated);
      setActiveReport(record);
      setActiveSession(null);
      if (authUser) {
        void fetchRemoteSessions().then(setCloudSessions);
      }
      navigate('report');
    },
    [activeSession, authUser, navigate]
  );

  const handleOpenReport = useCallback(
    async (s: SessionRecord) => {
      let record = s;
      if (s.questions.length === 0 && authUser) {
        const detail = await fetchRemoteSession(s.id);
        if (detail) record = detail;
      }
      setIsSharedReport(false);
      setActiveReport(record);
      navigate('report');
    },
    [authUser, navigate]
  );

  const handleRetryQuestion = useCallback(
    (question: QuestionItem, session: SessionRecord) => {
      const retryCfg: SessionConfig = {
        track: session.track,
        role: session.role,
        companyName: session.companyName,
        difficulty: 'Realistic',
        length: 'quick',
        style: 'Balanced',
        mode: 'SINGLE',
        context: '',
      };
      prefetchTtsAudio(question.text, question.interviewerId);
      setActiveSession({
        id: `vk-retry-${Date.now()}`,
        config: retryCfg,
        questions: [question],
      });
      navigate('interview');
    },
    [navigate]
  );

  return (
    <div className="min-h-screen bg-obsidian text-slate-100">
      <Navbar
        route={route}
        onNavigate={navigate}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        health={health}
        user={authUser}
        billing={billing}
        onSignIn={() => setAuthOpen(true)}
        onSignOut={() => void handleSignOut()}
      />

      {authUser && authUser.email_verified === false && route !== 'verify-email' && (
        <div className="no-print border-b border-amber-500/25 bg-amber-500/10 px-4 py-2 text-center text-[11px] leading-relaxed text-amber-200">
          Verify your email ({authUser.email}) to secure your account.{' '}
          <button
            type="button"
            onClick={() => void handleResendVerification()}
            disabled={resendingVerification}
            className="font-semibold underline underline-offset-2 hover:text-white disabled:opacity-60"
          >
            {resendingVerification ? 'Sending...' : 'Resend verification email'}
          </button>
          {verificationNotice && <span> · {verificationNotice}</span>}
          {verificationDevLink && (
            <a
              href={verificationDevLink}
              className="ml-1 font-semibold text-white underline underline-offset-2"
            >
              Open verification link
            </a>
          )}
        </div>
      )}

      <main>
        <Suspense
          fallback={
            <div className="mx-auto max-w-6xl px-4 py-16 text-center font-mono text-xs uppercase tracking-[0.14em] text-slate-400">
              Loading studio...
            </div>
          }
        >
          {route === 'landing' && <Landing onNavigate={navigate} onQuickTrack={handleQuickTrack} />}
          {route === 'setup' && (
            <Setup
              initialTrack={initialTrack}
              isPro={isPro}
              weeklyUsed={weeklyUsage.used}
              weeklyLimit={weeklyUsage.limit}
              onUpgrade={() => navigate('billing')}
              onBack={() => navigate('landing')}
              onStart={handleStartSession}
            />
          )}
          {route === 'interview' &&
            (activeSession ? (
              <Interview
                sessionId={activeSession.id}
                config={activeSession.config}
                questions={activeSession.questions}
                isPro={isPro}
                onUpgrade={() => navigate('billing')}
                onFinish={handleFinishSession}
                onExit={() => navigate('dashboard')}
              />
            ) : (
              <Setup
                initialTrack={initialTrack}
                isPro={isPro}
                weeklyUsed={weeklyUsage.used}
                weeklyLimit={weeklyUsage.limit}
                onUpgrade={() => navigate('billing')}
                onBack={() => navigate('landing')}
                onStart={handleStartSession}
              />
            ))}
          {route === 'dashboard' && (
            <Dashboard
              sessions={sessions}
              user={authUser}
              billing={billing}
              onSignIn={() => setAuthOpen(true)}
              onUpgrade={() => navigate('billing')}
              onStartNew={(track) => {
                if (track) setInitialTrack(track);
                navigate('setup');
              }}
              onOpenReport={(s) => {
                void handleOpenReport(s);
              }}
            />
          )}
          {route === 'report' &&
            (activeReport ? (
              <Report
                session={activeReport}
                isPro={isPro || isSharedReport}
                isSharedView={isSharedReport}
                onUpgrade={() => navigate('billing')}
                onRetryQuestion={handleRetryQuestion}
                onBack={() => navigate('dashboard')}
              />
            ) : (
              <Dashboard
                sessions={sessions}
                user={authUser}
                billing={billing}
                onSignIn={() => setAuthOpen(true)}
                onUpgrade={() => navigate('billing')}
                onStartNew={(track) => {
                  if (track) setInitialTrack(track);
                  navigate('setup');
                }}
                onOpenReport={(s) => {
                  void handleOpenReport(s);
                }}
              />
            ))}
          {route === 'billing' && (
            <Billing
              user={authUser}
              billing={billing}
              onSignIn={() => setAuthOpen(true)}
              onRefresh={refreshBilling}
              onBack={() => navigate('dashboard')}
            />
          )}
          {route === 'architecture' && <Architecture health={health} />}
          {route === 'privacy' && <Privacy />}
          {route === 'terms' && <Terms />}
          {route === 'settings' && (
            <Settings
              user={authUser}
              onSignIn={() => setAuthOpen(true)}
              onAccountDeleted={() => {
                setAuthUser(null);
                setBilling(null);
                setCloudSessions([]);
                navigate('landing');
              }}
            />
          )}
          {(route === 'verify-email' || route === 'magic-link' || route === 'reset-password') && (
            <AuthAction
              key={route}
              mode={route}
              onAuthenticated={handleAuthAction}
              onContinue={() => navigate('dashboard')}
              onSignIn={() => {
                navigate('landing');
                setAuthOpen(true);
              }}
              onHome={() => navigate('landing')}
            />
          )}
        </Suspense>
      </main>

      <Footer />

      <CookieBanner />

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={(user) => {
          void handleAuthSuccess(user);
        }}
      />
    </div>
  );
}
