'use client';

import {
  ArrowRight,
  CalendarCheck,
  Check,
  CheckCheck,
  ChevronRight,
  Clock,
  Dumbbell,
  ListChecks,
  LoaderCircle,
  Moon,
  Timer,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  PLAN_NOTES,
  PLAN_WEEKS,
  WORKOUTS,
  WORKOUTS_PER_WEEK,
  effectiveSets,
  exerciseById,
  phaseForWeek,
  workoutByNumber,
} from '@/lib/catalog';
import {
  cn,
  formatDateFull,
  formatDateLong,
  formatInt,
  formatNum,
  formatTime,
  greetingFor,
  ordinal,
  setsLabel,
} from '@/lib/format';
import { haptic } from '@/lib/haptics';
import {
  activeSession,
  completedSessions,
  planPosition,
  sessionTotals,
  summarizeWeeks,
} from '@/lib/progression';
import type { LocalProfile, PlanClosure, SetLog, WorkoutKind, WorkoutSession } from '@/lib/types';
import { BottomSheet } from './BottomSheet';
import { CurtainPhoto, ExerciseImage } from './ExerciseMedia';
import { SyncBadge } from './SyncBadge';
import { useToast } from './Toast';
import { BrandMark, MorphIcon, Pill, SectionTitle } from './ui';

interface CloseWeekInfo {
  week: number;
  completed: number;
  remaining: number;
  nextWeek: number;
  finishesPlan: boolean;
}

export function HomeScreen({
  profile,
  sessions,
  logs,
  closures = [],
  onStart,
  onOpenActive,
  onCloseWeek,
}: {
  profile: LocalProfile;
  sessions: WorkoutSession[];
  logs: SetLog[];
  closures?: PlanClosure[];
  onStart: (kind: WorkoutKind) => Promise<void>;
  onOpenActive: (sessionId: string) => void;
  onCloseWeek: () => Promise<void>;
}) {
  const toast = useToast();
  const [planBOpen, setPlanBOpen] = useState(false);
  const [starting, setStarting] = useState<WorkoutKind | null>(null);
  // Número do treino aberto na janela de consulta (mantido ao fechar para a animação de saída).
  const [viewNumber, setViewNumber] = useState<number | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [closeWeekOpen, setCloseWeekOpen] = useState(false);
  const [closeWeekInfo, setCloseWeekInfo] = useState<CloseWeekInfo | null>(null);
  const [closingWeek, setClosingWeek] = useState(false);

  const pos = useMemo(() => planPosition(sessions, closures), [sessions, closures]);
  const active = useMemo(() => activeSession(sessions), [sessions]);
  const completed = useMemo(() => completedSessions(sessions), [sessions]);
  const weeks = useMemo(() => summarizeWeeks(sessions, logs, closures), [sessions, logs, closures]);

  const activeView = active;
  const heroNumber = activeView ? activeView.workoutNumber : pos.workoutNumber;
  const heroWeek = activeView ? activeView.planWeek : pos.week;
  const heroKind: WorkoutKind = activeView ? activeView.kind : 'full';
  const heroWorkout = workoutByNumber(heroNumber);
  const heroPhase = phaseForWeek(heroWeek);

  let totalSets: number;
  let exercisesCount: number;
  let setsDone = 0;
  let heroTotals: ReturnType<typeof sessionTotals> | null = null;
  if (activeView) {
    heroTotals = sessionTotals(activeView, logs);
    totalSets = heroTotals.setsPlanned;
    exercisesCount = activeView.exercises.length;
    setsDone = heroTotals.setsDone;
  } else {
    totalSets = heroWorkout.items.reduce((sum, i) => sum + effectiveSets(i.sets, heroWeek), 0);
    exercisesCount = heroWorkout.items.length;
  }
  const durationLabel = heroKind === 'plan_b' ? '~30 min' : '~50 min';
  const coverId = activeView?.exercises[0]?.performedId ?? heroWorkout.items[0]?.exerciseId ?? 'supino-reto-barra';

  const eyebrow = activeView
    ? activeView.kind === 'plan_b'
      ? `PLANO B · SEMANA ${String(heroWeek).padStart(2, '0')}`
      : `SEMANA ${String(heroWeek).padStart(2, '0')} · ${ordinal(heroNumber)} TREINO`
    : pos.planFinished
      ? `MANUTENÇÃO · ${ordinal(heroNumber)} TREINO`
      : `SEMANA ${String(heroWeek).padStart(2, '0')} · ${ordinal(heroNumber)} TREINO`;

  const cycleDoneNumbers = useMemo(() => {
    const set = new Set<number>();
    for (const s of completed.slice(0, pos.completedInWeek)) set.add(s.workoutNumber);
    return set;
  }, [completed, pos.completedInWeek]);

  const lastSession = completed[0] ?? null;
  const lastWorkout = lastSession ? workoutByNumber(lastSession.workoutNumber) : null;
  const lastTotals = lastSession ? sessionTotals(lastSession, logs) : null;
  const weekSummary = weeks[pos.week - 1];
  const planBList = heroWorkout.planB;
  const viewWorkout = viewNumber != null ? workoutByNumber(viewNumber) : null;
  const viewSets = viewWorkout
    ? viewWorkout.items.reduce((sum, i) => sum + effectiveSets(i.sets, pos.week), 0)
    : 0;

  function openWorkoutInfo(workoutNumber: number) {
    haptic(6);
    setViewNumber(workoutNumber);
    setViewOpen(true);
  }

  function closeWorkoutInfo() {
    setViewOpen(false);
  }

  const canCloseWeek =
    !activeView && !pos.planFinished && pos.completedInWeek > 0 && pos.completedInWeek < WORKOUTS_PER_WEEK;
  const closeWeekFinishesPlan = pos.cycle >= PLAN_WEEKS;
  const closeWeekNextWeek = Math.min(PLAN_WEEKS, pos.cycle + 1);

  function openCloseWeek() {
    haptic(6);
    setCloseWeekInfo({
      week: pos.week,
      completed: pos.completedInWeek,
      remaining: WORKOUTS_PER_WEEK - pos.completedInWeek,
      nextWeek: closeWeekNextWeek,
      finishesPlan: closeWeekFinishesPlan,
    });
    setCloseWeekOpen(true);
  }

  async function confirmCloseWeek() {
    if (closingWeek || !closeWeekInfo) return;
    setClosingWeek(true);
    try {
      await onCloseWeek();
      haptic([12, 40, 24]);
      toast(
        closeWeekInfo.finishesPlan
          ? `Semana ${closeWeekInfo.week} encerrada. Plano de 12 semanas concluído — o app segue em manutenção.`
          : `Semana ${closeWeekInfo.week} encerrada. Próximo: semana ${closeWeekInfo.nextWeek}, 1º treino.`,
        'success',
      );
      setCloseWeekOpen(false);
    } catch {
      toast('Não foi possível encerrar a semana agora. Tente de novo.', 'error');
    } finally {
      setClosingWeek(false);
    }
  }

  async function start(kind: WorkoutKind) {
    if (starting) return;
    setStarting(kind);
    try {
      await onStart(kind);
      setPlanBOpen(false);
    } catch {
      toast('Não foi possível iniciar o treino. Tente de novo.', 'error');
    } finally {
      setStarting(null);
    }
  }

  return (
    <div className="page home-page">
      <header className="home-top">
        <div className="home-top-row">
          <div className="brand-row">
            <BrandMark size={32} />
            <span className="wordmark">Pedro Treino</span>
          </div>
          <SyncBadge />
        </div>
        <p className="home-date">{formatDateLong()}</p>
        <h1 className="home-greeting">
          {greetingFor()}, {profile.displayName}.
        </h1>
      </header>

      <section className="hero-card" aria-labelledby="hero-title">
        <div className="hero-media" key={`${coverId}-${activeView?.id ?? 'next'}`}>
          <CurtainPhoto exerciseId={coverId} className="hero-curtain" alt="" />
        </div>
        <div className="hero-shade" aria-hidden="true" />
        <div className="hero-body">
          <div className="hero-top">
            <span className="eyebrow eyebrow--pill">{eyebrow}</span>
            {activeView && (
              <span className="live-pill">
                <span className="live-dot" /> Em andamento
              </span>
            )}
          </div>
          <div className="hero-title-wrap">
            <span className="hero-number" aria-hidden="true">
              {String(heroNumber).padStart(2, '0')}
            </span>
            <h2 id="hero-title">{heroWorkout.title}</h2>
          </div>
          <p className="hero-focus">{heroWorkout.focus}</p>
          <div className="hero-chips">
            <span>
              <ListChecks size={15} /> {exercisesCount} exercícios
            </span>
            <span>
              <Dumbbell size={15} />{' '}
              {activeView ? `${setsDone} de ${totalSets} séries` : setsLabel(totalSets)}
            </span>
            <span>
              <Clock size={15} /> {durationLabel}
            </span>
          </div>
        </div>
      </section>

      <div className="home-actions">
        {activeView ? (
          <>
            <button
              type="button"
              className="btn btn-primary btn-hero"
              onClick={() => onOpenActive(activeView.id)}
            >
              Continuar treino
              <MorphIcon name="arrowRight" size={21} />
            </button>
            <p className="under-cta">
              {setsDone === 0
                ? `${heroWorkout.title} · toque para começar de onde parou`
                : `${setsDone} de ${totalSets} séries concluídas · toque para retomar`}
            </p>
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn btn-primary btn-hero"
              onClick={() => void start('full')}
              disabled={starting !== null}
            >
              {starting === 'full' ? (
                <>
                  <LoaderCircle size={21} className="spin" /> Montando treino…
                </>
              ) : (
                <>
                  Começar treino
                  <MorphIcon name="arrowRight" size={21} />
                </>
              )}
            </button>
            <button type="button" className="text-action" onClick={() => setPlanBOpen(true)}>
              <Timer size={16} /> Sem tempo hoje? Fazer Plano B · 30 min
            </button>
          </>
        )}
      </div>

      <section className="home-section" aria-labelledby="cycle-title">
        <SectionTitle
          action={
            <span className="muted small">
              {pos.planFinished ? 'Ciclo concluído' : `${pos.completedInWeek} de 5 feitos`}
            </span>
          }
        >
          <span id="cycle-title">Ciclo de 5 treinos</span>
        </SectionTitle>

        <div className="cycle-bar" aria-hidden="true">
          {WORKOUTS.map((w) => (
            <span
              key={w.number}
              className={cn(
                'cycle-seg',
                cycleDoneNumbers.has(w.number) && 'is-done',
                !activeView && w.number === pos.workoutNumber && 'is-next',
              )}
            />
          ))}
        </div>

        <ol className="workout-list">
          {WORKOUTS.map((w) => {
            const isDone = cycleDoneNumbers.has(w.number);
            const isNext = !isDone && w.number === pos.workoutNumber;
            const setsForWeek = w.items.reduce((sum, i) => sum + effectiveSets(i.sets, pos.week), 0);
            return (
              <li key={w.number}>
                <button
                  type="button"
                  className={cn('workout-row', isNext && 'is-next', isDone && 'is-done')}
                  onClick={() => openWorkoutInfo(w.number)}
                  aria-label={`Ver exercícios do ${ordinal(w.number)} treino: ${w.title}`}
                >
                  <span className="workout-index" aria-hidden="true">
                    {isDone ? <Check size={18} strokeWidth={2.8} /> : String(w.number).padStart(2, '0')}
                  </span>
                  <span className="workout-row-text">
                    <strong>{w.title}</strong>
                    <span>{w.focus}</span>
                  </span>
                  <span className="workout-row-end">
                    {isNext ? (
                      <span className="chip chip--accent">Próximo</span>
                    ) : isDone ? (
                      <span className="workout-row-meta">Feito</span>
                    ) : (
                      <span className="workout-row-meta">
                        {w.items.length} exerc. · {setsForWeek} séries
                      </span>
                    )}
                    <ChevronRight size={17} strokeWidth={2.2} className="workout-row-chevron" aria-hidden="true" />
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        {canCloseWeek && (
          <button type="button" className="text-action close-week-action" onClick={openCloseWeek}>
            <CalendarCheck size={16} />{' '}
            {closeWeekFinishesPlan
              ? `Encerrar semana ${pos.week} e concluir o plano`
              : `Encerrar semana ${pos.week} e avançar para a ${closeWeekNextWeek}`}
          </button>
        )}
        <p className="home-note">
          <span className="accent-text">{heroPhase.rir}</span> · {heroPhase.note}
        </p>
      </section>

      {lastSession && lastWorkout && lastTotals && (
        <section className="card last-card" aria-labelledby="last-title">
          <div className="last-card-head">
            <span className="eyebrow">ÚLTIMO TREINO</span>
            <span className="muted small">
              {formatDateFull(lastSession.completedAt)} · {formatTime(lastSession.completedAt ?? lastSession.updatedAt)}
            </span>
          </div>
          <div className="last-card-title">
            <h3 id="last-title">
              {ordinal(lastSession.workoutNumber)} treino · {lastWorkout.title}
            </h3>
            {lastSession.kind === 'plan_b' && <Pill tone="accent">Plano B</Pill>}
          </div>
          <div className="stat-strip">
            <div>
              <span>Volume</span>
              <strong>{formatInt(lastTotals.volume)} kg</strong>
            </div>
            <div>
              <span>Séries</span>
              <strong>
                {lastTotals.setsDone}
                <small>/{lastTotals.setsPlanned}</small>
              </strong>
            </div>
            <div>
              <span>Sono</span>
              <strong>
                {lastSession.sleepHours != null ? `${formatNum(lastSession.sleepHours)} h` : '—'}
              </strong>
            </div>
            <div>
              <span>Energia</span>
              <strong>{lastSession.energy != null ? `${lastSession.energy}/5` : '—'}</strong>
            </div>
          </div>
        </section>
      )}

      {weekSummary && lastSession && (
        <p className="home-foot">
          <Moon size={14} /> Semana {pos.week} de 12 · {weekSummary.workouts}/5 treinos
          {weekSummary.avgSleep != null ? ` · sono médio ${formatNum(weekSummary.avgSleep)} h` : ''}
        </p>
      )}

      <BottomSheet
        open={planBOpen}
        onClose={() => setPlanBOpen(false)}
        eyebrow={`${ordinal(pos.workoutNumber)} treino · ${heroWorkout.title}`}
        title="Plano B · 30 min"
        size="tall"
      >
        <p className="sheet-lead">{PLAN_NOTES.planB}</p>
        <ul className="sheet-exercise-list">
          {planBList.map((item, index) => {
            const def = exerciseById(item.exerciseId);
            const sets = effectiveSets(item.sets, pos.week);
            return (
              <li key={item.exerciseId} className="sheet-exercise-item">
                <span className="sheet-exercise-num">{index + 1}</span>
                <ExerciseImage exerciseId={item.exerciseId} className="sheet-exercise-thumb" alt="" />
                <div className="sheet-exercise-text">
                  <strong>{def.name}</strong>
                  <span>
                    {sets} × {item.low}–{item.high} repetições
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="sheet-note">
          O Plano B conta como o {ordinal(pos.workoutNumber)} treino e avança o ciclo normalmente. A progressão de carga continua a mesma.
        </p>
        <div className="sheet-footer">
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={() => void start('plan_b')}
            disabled={starting !== null}
          >
            {starting === 'plan_b' ? (
              <>
                <LoaderCircle size={20} className="spin" /> Montando Plano B…
              </>
            ) : (
              <>
                Começar Plano B <ArrowRight size={20} />
              </>
            )}
          </button>
        </div>
      </BottomSheet>

      <BottomSheet
        open={closeWeekOpen}
        onClose={() => {
          if (!closingWeek) setCloseWeekOpen(false);
        }}
        dismissible={!closingWeek}
        eyebrow={
          closeWeekInfo
            ? `SEMANA ${String(closeWeekInfo.week).padStart(2, '0')} · ${closeWeekInfo.completed} DE ${WORKOUTS_PER_WEEK} TREINOS`
            : 'ENCERRAR SEMANA'
        }
        title={closeWeekInfo ? `Encerrar a semana ${closeWeekInfo.week}?` : 'Encerrar semana'}
      >
        {closeWeekInfo && (
          <>
            <p className="sheet-lead">
              A academia fechou, a semana acabou ou não vai dar para fazer{' '}
              {closeWeekInfo.remaining === 1 ? 'o último treino' : `os outros ${closeWeekInfo.remaining} treinos`}?
              Encerrar agora mantém {closeWeekInfo.completed === 1 ? 'o treino feito' : `os ${closeWeekInfo.completed} treinos feitos`}{' '}
              no histórico e{' '}
              {closeWeekInfo.finishesPlan
                ? 'conclui as 12 semanas do plano. O app passa para a manutenção.'
                : `avança direto para a semana ${closeWeekInfo.nextWeek} · 1º treino (${workoutByNumber(1).title}).`}
            </p>
            <p className="sheet-note">
              {closeWeekInfo.remaining === 1
                ? 'O treino que falta não conta como feito.'
                : `Os ${closeWeekInfo.remaining} treinos que faltam não contam como feitos.`}{' '}
              A progressão de carga e a fase continuam pela semana{' '}
              {closeWeekInfo.finishesPlan ? PLAN_WEEKS : closeWeekInfo.nextWeek}. Essa ação não pode ser desfeita.
            </p>
            <div className="sheet-footer">
              <button
                type="button"
                className="btn btn-secondary btn-block"
                onClick={() => setCloseWeekOpen(false)}
                disabled={closingWeek}
              >
                Continuar na semana {closeWeekInfo.week}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-block"
                onClick={() => void confirmCloseWeek()}
                disabled={closingWeek}
              >
                {closingWeek ? (
                  <LoaderCircle size={20} className="spin" />
                ) : (
                  <CheckCheck size={20} strokeWidth={2.6} />
                )}
                {closeWeekInfo.finishesPlan
                  ? 'Encerrar e concluir o plano'
                  : `Encerrar e ir para a semana ${closeWeekInfo.nextWeek}`}
              </button>
            </div>
          </>
        )}
      </BottomSheet>

      <BottomSheet
        open={viewOpen}
        onClose={closeWorkoutInfo}
        eyebrow={`${ordinal(viewWorkout?.number ?? 1)} treino do ciclo${
          viewWorkout && !pos.planFinished && viewWorkout.number === pos.workoutNumber ? ' · próximo' : ''
        }`}
        title={viewWorkout?.title ?? 'Treino'}
        size="tall"
      >
        {viewWorkout && (
          <>
            <p className="sheet-lead">{viewWorkout.focus}</p>
            <div className="workout-sheet-meta">
              <span>
                <ListChecks size={14} aria-hidden="true" /> {viewWorkout.items.length} exercícios
              </span>
              <span>
                <Dumbbell size={14} aria-hidden="true" /> {setsLabel(viewSets)} nesta fase
              </span>
              <span>
                <Clock size={14} aria-hidden="true" /> ~50 min
              </span>
            </div>
            <ul className="sheet-exercise-list">
              {viewWorkout.items.map((item, index) => {
                const def = exerciseById(item.exerciseId);
                const sets = effectiveSets(item.sets, pos.week);
                return (
                  <li key={item.exerciseId} className="sheet-exercise-item">
                    <span className="sheet-exercise-num">{index + 1}</span>
                    <ExerciseImage exerciseId={item.exerciseId} className="sheet-exercise-thumb" alt="" />
                    <span className="sheet-exercise-text">
                      <strong>{def.name}</strong>
                      <span>
                        {setsLabel(sets)} × {item.low}–{item.high} repetições
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="sheet-note">
              {!pos.planFinished && viewWorkout.number === pos.workoutNumber
                ? 'Este é o próximo treino do ciclo. Para começar, use “Começar treino” na tela inicial — o app monta a sessão com as cargas e metas do seu histórico.'
                : 'Esta janela é só para consultar o treino. Para treinar, use “Começar treino” na tela inicial quando for a vez dele no ciclo.'}
            </p>
          </>
        )}
      </BottomSheet>
    </div>
  );
}
