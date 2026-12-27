'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { useState, useEffect, useCallback } from 'react';
import type { Session } from '@supabase/supabase-js';
import { WORKOUTS_PER_WEEK } from '@/lib/catalog';
import { planPosition, activeSession, buildSessionExercises } from '@/lib/progression';
import { db, newId, nowIso, putClosureLocal, putProfileLocal, putSessionLocal } from '@/lib/db';
import { initInstallPrompt } from '@/lib/pwa';
import { AUTH_FLAG_KEY, supabase } from '@/lib/supabase';
import { bootstrapAccount, makeDefaultProfile } from '@/lib/sync';
import type { PlanClosure, WorkoutKind, WorkoutSession } from '@/lib/types';
import { ActiveWorkout } from './ActiveWorkout';
import { LoginScreen, ResetPasswordScreen, Splash } from './AuthScreen';
import { CompletionScreen } from './CompletionScreen';
import { HomeScreen } from './HomeScreen';
import { ProgressScreen, type ProgressTab } from './ProgressScreen';
import { RubberScroll } from './RubberScroll';
import { SettingsScreen } from './SettingsScreen';
import { SyncProvider } from './SyncProvider';
import { ToastProvider, useToast } from './Toast';
import { MorphIcon, type MorphIconName } from './ui';
import { haptic } from '@/lib/haptics';

type Tab = 'treino' | 'progresso' | 'ajustes';
type Phase = 'loading' | 'login' | 'ready' | 'recovery';

interface AppUser {
  id: string;
  email: string;
}

const CACHED_USER_KEY = 'pw_cached_user';

function readCachedUser(): AppUser | null {
  try {
    const raw = window.localStorage.getItem(CACHED_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { id?: string; email?: string };
    if (!parsed.id) return null;
    return { id: parsed.id, email: parsed.email ?? '' };
  } catch {
    return null;
  }
}

function cacheUser(user: AppUser): void {
  try {
    window.localStorage.setItem(CACHED_USER_KEY, JSON.stringify(user));
  } catch {
    // armazenamento indisponível: o app continua funcionando online
  }
}

function clearCachedUser(): void {
  try {
    window.localStorage.removeItem(CACHED_USER_KEY);
  } catch {
    // ignorar
  }
}

function cleanRecoveryUrl(): void {
  try {
    window.history.replaceState(null, '', window.location.pathname);
  } catch {
    // ignorar
  }
}

// ---------------------------------------------------------------------------
// App autenticado
// ---------------------------------------------------------------------------

const TABS: Array<{ id: Tab; label: string; icon: MorphIconName }> = [
  { id: 'treino', label: 'Treino', icon: 'dumbbell' },
  { id: 'progresso', label: 'Progresso', icon: 'chart' },
  { id: 'ajustes', label: 'Ajustes', icon: 'settings' },
];

function AuthedApp({ user, onSignedOut }: { user: AppUser; onSignedOut: () => void }) {
  const toast = useToast();
  const [booted, setBooted] = useState(false);
  const [tab, setTab] = useState<Tab>('treino');
  const [progressTab, setProgressTab] = useState<ProgressTab>('resumo');
  const [activeViewOpen, setActiveViewOpen] = useState(false);
  const [completionId, setCompletionId] = useState<string | null>(null);

  const profile = useLiveQuery(() => db.profiles.get(user.id), [user.id]);
  const sessions = useLiveQuery(() => db.sessions.toArray(), []);
  const logs = useLiveQuery(() => db.setLogs.toArray(), []);
  const measurements = useLiveQuery(() => db.measurements.toArray(), []);
  const closures = useLiveQuery(() => db.closures.toArray(), []);

  // Cria ou recupera o perfil da conta antes de mostrar o app.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await bootstrapAccount(user.id, user.email);
      } catch {
        const existing = await db.profiles.get(user.id).catch(() => undefined);
        if (!existing) {
          await putProfileLocal(makeDefaultProfile(user.id, user.email), true).catch(() => undefined);
        }
      }
      if (!cancelled) setBooted(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [user.id, user.email]);

  const changeTab = useCallback((next: Tab) => {
    haptic(6);
    setTab(next);
  }, []);

  const handleStart = useCallback(
    async (kind: WorkoutKind) => {
      if (!sessions || !logs) return;
      const existing = activeSession(sessions);
      if (existing) {
        setActiveViewOpen(true);
        return;
      }
      const liveSessions = sessions.filter((s) => !s.deletedAt);
      const liveLogs = logs.filter((l) => !l.deletedAt);
      const liveClosures = (closures ?? []).filter((c) => !c.deletedAt);
      const pos = planPosition(liveSessions, liveClosures);
      const now = nowIso();
      const newSession: WorkoutSession = {
        id: newId(),
        workoutNumber: pos.workoutNumber,
        planWeek: pos.week,
        kind,
        status: 'active',
        startedAt: now,
        completedAt: null,
        sleepHours: null,
        energy: null,
        note: '',
        exercises: buildSessionExercises(pos.week, pos.workoutNumber, kind, liveSessions, liveLogs),
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      await putSessionLocal(newSession);
      setActiveViewOpen(true);
    },
    [sessions, logs, closures],
  );

  const handleCloseWeek = useCallback(async () => {
    if (!sessions || !closures) throw new Error('Dados ainda carregando.');
    const liveSessions = sessions.filter((s) => !s.deletedAt);
    const liveClosures = closures.filter((c) => !c.deletedAt);
    if (activeSession(liveSessions)) throw new Error('Há um treino em andamento.');
    const pos = planPosition(liveSessions, liveClosures);
    if (pos.planFinished || pos.completedInWeek <= 0 || pos.completedInWeek >= WORKOUTS_PER_WEEK) {
      throw new Error('Não há semana em andamento para encerrar.');
    }
    const now = nowIso();
    const closure: PlanClosure = {
      id: newId(),
      cycle: pos.cycle,
      planWeek: pos.week,
      skipped: WORKOUTS_PER_WEEK - pos.completedInWeek,
      closedAt: now,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await putClosureLocal(closure);
  }, [sessions, closures]);

  const handleFinished = useCallback((sessionId: string) => {
    setActiveViewOpen(false);
    setCompletionId(sessionId);
  }, []);

  const handleDiscarded = useCallback(() => {
    setActiveViewOpen(false);
    toast('Treino descartado. Ele não conta no ciclo.');
  }, [toast]);

  if (!booted || !profile || !sessions || !logs || !measurements || !closures) {
    return <Splash label="Carregando seus dados" />;
  }

  const liveSessions = sessions.filter((s) => !s.deletedAt);
  const liveLogs = logs.filter((l) => !l.deletedAt);
  const liveMeasurements = measurements.filter((m) => !m.deletedAt);
  const liveClosures = closures.filter((c) => !c.deletedAt);
  const active = activeSession(liveSessions);
  const completionSession = completionId ? sessions.find((s) => s.id === completionId && s.status === 'completed') ?? null : null;

  return (
    <div className="app-shell">
      <div id="app-content" className="app-content">
        <div className="screen-area">
          {tab === 'treino' && (
            <RubberScroll key="treino" resetKey={tab} className="tab-scroll" ariaLabel="Treino">
              <HomeScreen
                profile={profile}
                sessions={liveSessions}
                logs={liveLogs}
                closures={liveClosures}
                onStart={handleStart}
                onOpenActive={() => setActiveViewOpen(true)}
                onCloseWeek={handleCloseWeek}
              />
            </RubberScroll>
          )}

          {tab === 'progresso' && (
            <ProgressScreen
              profile={profile}
              sessions={liveSessions}
              logs={liveLogs}
              measurements={liveMeasurements}
              closures={liveClosures}
              tab={progressTab}
              onTabChange={setProgressTab}
            />
          )}

          {tab === 'ajustes' && (
            <RubberScroll key="ajustes" resetKey={tab} className="tab-scroll" ariaLabel="Ajustes">
              <SettingsScreen profile={profile} onSignedOut={onSignedOut} />
            </RubberScroll>
          )}
        </div>

        <nav className="tabbar" aria-label="Navegação principal">
          {TABS.map((t) => {
            const activeTab = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                className={`tab-btn${activeTab ? ' is-active' : ''}`}
                aria-current={activeTab ? 'page' : undefined}
                onClick={() => {
                  if (!activeTab) changeTab(t.id);
                }}
              >
                <span className="tab-icon">
                  <MorphIcon name={t.icon} size={22} strokeWidth={activeTab ? 2.5 : 2} />
                </span>
                <span>{t.label}</span>
                {t.id === 'treino' && active && <i className="tab-live-dot" aria-label="Treino em andamento" />}
              </button>
            );
          })}
        </nav>
      </div>

      {activeViewOpen && active && (
        <ActiveWorkout
          session={active}
          allLogs={liveLogs}
          allSessions={liveSessions}
          profile={profile}
          onExit={() => setActiveViewOpen(false)}
          onFinished={handleFinished}
          onDiscarded={handleDiscarded}
        />
      )}

      {!activeViewOpen && completionSession && (
        <CompletionScreen
          session={completionSession}
          logs={liveLogs}
          sessions={liveSessions}
          closures={liveClosures}
          onHome={() => {
            setCompletionId(null);
            setTab('treino');
          }}
          onProgress={() => {
            setCompletionId(null);
            setTab('progresso');
            setProgressTab('resumo');
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Raiz: sessão, login, recuperação de senha
// ---------------------------------------------------------------------------

function hasRecoveryHint(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hash.includes('type=recovery') || window.location.search.includes('type=recovery');
}

export function AppShell() {
  // O link de recuperação de senha chega no hash da URL; já começamos na tela certa.
  const [phase, setPhase] = useState<Phase>(() => (hasRecoveryHint() ? 'recovery' : 'loading'));
  const [user, setUser] = useState<AppUser | null>(null);

  const enterWithSession = useCallback((session: Session) => {
    const nextUser: AppUser = {
      id: session.user.id,
      email: session.user.email ?? '',
    };
    try {
      window.localStorage.setItem(AUTH_FLAG_KEY, '1');
    } catch {
      // ignorar
    }
    cacheUser(nextUser);
    setUser(nextUser);
    setPhase('ready');
  }, []);

  const enterOffline = useCallback((cached: AppUser) => {
    setUser(cached);
    setPhase('ready');
  }, []);

  const goToLogin = useCallback(() => {
    try {
      window.localStorage.removeItem(AUTH_FLAG_KEY);
    } catch {
      // ignorar
    }
    clearCachedUser();
    setUser(null);
    setPhase('login');
  }, []);

  useEffect(() => {
    initInstallPrompt();

    let cancelled = false;
    const recoveryLink = hasRecoveryHint();
    const cached = typeof window !== 'undefined' ? readCachedUser() : null;

    // Aviso de link expirado/erro no hash (ex.: link de recuperação vencido).
    const hash = typeof window !== 'undefined' ? window.location.hash : '';
    if (hash.includes('error_description') || hash.includes('error=')) {
      try {
        window.sessionStorage.setItem(
          'pw_auth_notice',
          'O link de redefinição expirou ou não é válido. Peça um novo link em “Esqueci minha senha”.',
        );
      } catch {
        // ignorar
      }
      cleanRecoveryUrl();
    }

    if (!recoveryLink) {
      (async () => {
        let flag = false;
        try {
          flag = window.localStorage.getItem(AUTH_FLAG_KEY) === '1';
        } catch {
          flag = false;
        }
        try {
          const result = await supabase.auth.getSession();
          if (cancelled) return;
          const session = result.data.session;
          if (session?.user) {
            const nextUser: AppUser = { id: session.user.id, email: session.user.email ?? cached?.email ?? '' };
            try {
              window.localStorage.setItem(AUTH_FLAG_KEY, '1');
            } catch {
              // ignorar
            }
            cacheUser(nextUser);
            setUser(nextUser);
            setPhase('ready');
            return;
          }
          if (flag && cached) {
            // Offline (ou sessão expirada sem rede): deixa entrar com os dados locais.
            if (typeof navigator === 'undefined' || !navigator.onLine) {
              enterOffline(cached);
            } else {
              // Sem sessão válida e com internet: tenta uma vez mais pelo cache; se falhar, volta ao login.
              enterOffline(cached);
            }
            return;
          }
          setPhase('login');
        } catch {
          if (cancelled) return;
          if (flag && cached) enterOffline(cached);
          else setPhase('login');
        }
      })();
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setPhase('recovery');
        return;
      }
      if (event === 'SIGNED_OUT') {
        // Sem internet, um erro de renovação não deve derrubar quem está usando o app offline.
        const offline = typeof navigator !== 'undefined' && !navigator.onLine;
        let flag = false;
        try {
          flag = window.localStorage.getItem(AUTH_FLAG_KEY) === '1';
        } catch {
          flag = false;
        }
        if (offline && flag && cached) return;
        goToLogin();
        return;
      }
      if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') && session?.user) {
        const nextUser: AppUser = { id: session.user.id, email: session.user.email ?? '' };
        if (event === 'SIGNED_IN') {
          try {
            window.localStorage.setItem(AUTH_FLAG_KEY, '1');
          } catch {
            // ignorar
          }
          cacheUser(nextUser);
          setUser(nextUser);
          setPhase((prev) => (prev === 'recovery' ? prev : 'ready'));
        }
      }
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, [enterOffline, goToLogin]);

  function handleRecoveryDone() {
    cleanRecoveryUrl();
    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (data.session?.user) enterWithSession(data.session);
        else goToLogin();
      })
      .catch(() => goToLogin());
  }

  function handleRecoveryCancel() {
    cleanRecoveryUrl();
    void supabase.auth
      .signOut({ scope: 'local' })
      .catch(() => undefined)
      .finally(() => goToLogin());
  }

  return (
    <ToastProvider>
      {phase === 'loading' && <Splash />}
      {phase === 'login' && <LoginScreen onAuthed={enterWithSession} />}
      {phase === 'recovery' && <ResetPasswordScreen onDone={handleRecoveryDone} onCancel={handleRecoveryCancel} />}
      {phase === 'ready' && user && (
        <SyncProvider userId={user.id}>
          <AuthedApp
            user={user}
            onSignedOut={() => {
              setUser(null);
              setPhase('login');
            }}
          />
        </SyncProvider>
      )}
      {phase === 'ready' && !user && <LoginScreen onAuthed={enterWithSession} />}
    </ToastProvider>
  );
}
