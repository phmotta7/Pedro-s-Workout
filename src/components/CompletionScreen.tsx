'use client';

import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, BarChart3, Check, Clock, Dumbbell, Flame, Moon, Zap } from 'lucide-react';
import { useMemo } from 'react';
import { PLAN_WEEKS, WORKOUTS_PER_WEEK, workoutByNumber } from '@/lib/catalog';
import {
  formatDateFull,
  formatDuration,
  formatInt,
  formatNum,
  formatTime,
  ordinal,
} from '@/lib/format';
import { planPosition, sessionTotals, summarizeWeeks } from '@/lib/progression';
import type { PlanClosure, SetLog, WorkoutSession } from '@/lib/types';
import { useBackDismiss } from './BottomSheet';
import { RubberScroll } from './RubberScroll';

function CycleDots({ done }: { done: number }) {
  return (
    <div className="done-cycle" aria-label={`${done} de ${WORKOUTS_PER_WEEK} treinos do ciclo`}>
      {Array.from({ length: WORKOUTS_PER_WEEK }).map((_, i) => (
        <span key={i} className={i < done ? 'is-done' : ''}>
          {i < done && <Check size={13} strokeWidth={3.2} />}
        </span>
      ))}
    </div>
  );
}

export function CompletionScreen({
  session,
  logs,
  sessions,
  closures = [],
  onHome,
  onProgress,
}: {
  session: WorkoutSession;
  logs: SetLog[];
  sessions: WorkoutSession[];
  closures?: PlanClosure[];
  onHome: () => void;
  onProgress: () => void;
}) {
  const reduce = useReducedMotion();
  useBackDismiss(true, onHome);

  const workout = workoutByNumber(session.workoutNumber);
  const totals = useMemo(() => sessionTotals(session, logs), [session, logs]);
  const pos = useMemo(() => planPosition(sessions, closures), [sessions, closures]);
  const weekSummary = useMemo(
    () => summarizeWeeks(sessions, logs, closures).find((w) => w.week === session.planWeek) ?? null,
    [sessions, logs, closures, session.planWeek],
  );
  const nextWorkout = workoutByNumber(pos.workoutNumber);
  const duration = session.completedAt ? formatDuration(session.startedAt, session.completedAt) : '—';
  const weekDoneCount = weekSummary?.workouts ?? pos.completedInWeek;
  const cycleDone = pos.planFinished ? WORKOUTS_PER_WEEK : pos.completedInWeek;
  const partial = totals.setsDone < totals.setsPlanned;

  return (
    <div className="active-overlay done-overlay" role="dialog" aria-modal="true" aria-label="Treino concluído">
      <div className="active-frame done-frame">
        <RubberScroll className="done-scroll" ariaLabel="Resumo do treino concluído">
          <div className="done-page">
            <motion.div
              className="done-mark"
              initial={reduce ? { opacity: 0 } : { scale: 0.5, opacity: 0 }}
              animate={reduce ? { opacity: 1 } : { scale: 1, opacity: 1 }}
              transition={{ type: 'spring', bounce: 0.28, duration: 0.55 }}
            >
              <span className="done-mark-ring" aria-hidden="true" />
              <Check size={44} strokeWidth={3} />
            </motion.div>

            <span className="eyebrow done-eyebrow">TREINO CONCLUÍDO</span>
            <h1 className="done-title">
              {ordinal(session.workoutNumber)} treino
              <br />
              <span>{workout.title}</span>
            </h1>
            <p className="done-sub">
              {formatDateFull(session.completedAt)} · {formatTime(session.completedAt ?? session.updatedAt)} · Semana{' '}
              {session.planWeek}
              {session.kind === 'plan_b' ? ' · Plano B' : ''}
            </p>

            {partial && (
              <p className="done-partial">
                Treino finalizado com {totals.setsDone} de {totals.setsPlanned} séries. Conta no ciclo e o que foi feito
                ficou registrado.
              </p>
            )}

            <div className="done-stats">
              <div>
                <Dumbbell size={17} aria-hidden="true" />
                <span>Séries</span>
                <strong>
                  {totals.setsDone}
                  <small>/{totals.setsPlanned}</small>
                </strong>
              </div>
              <div>
                <Flame size={17} aria-hidden="true" />
                <span>Volume</span>
                <strong>{formatInt(totals.volume)} kg</strong>
              </div>
              <div>
                <Clock size={17} aria-hidden="true" />
                <span>Duração</span>
                <strong>{duration}</strong>
              </div>
              <div>
                <Moon size={17} aria-hidden="true" />
                <span>Sono</span>
                <strong>{session.sleepHours != null ? `${formatNum(session.sleepHours)} h` : '—'}</strong>
              </div>
              <div>
                <Zap size={17} aria-hidden="true" />
                <span>Energia</span>
                <strong>{session.energy != null ? `${session.energy}/5` : '—'}</strong>
              </div>
              <div>
                <Check size={17} aria-hidden="true" />
                <span>Exercícios</span>
                <strong>
                  {totals.exercisesDone}
                  <small>/{session.exercises.length}</small>
                </strong>
              </div>
            </div>

            {session.note && (
              <div className="done-note">
                <span className="eyebrow">ANOTAÇÃO</span>
                <p>{session.note}</p>
              </div>
            )}

            <section className="done-next">
              {pos.planFinished ? (
                <>
                  <span className="eyebrow">CICLO DE 12 SEMANAS COMPLETO</span>
                  <h2>Você chegou às 12 semanas.</h2>
                  <p>
                    Foram {pos.completedCount} treinos registrados. O app continua funcionando em ciclos de 5 treinos:
                    mantenha a progressão de carga e a técnica.
                  </p>
                  <CycleDots done={cycleDone} />
                </>
              ) : (
                <>
                  <span className="eyebrow">
                    SEMANA {String(session.planWeek).padStart(2, '0')} · {weekDoneCount} DE {WORKOUTS_PER_WEEK} TREINOS
                  </span>
                  <h2>
                    Próximo: {ordinal(pos.workoutNumber)} treino
                    <span> · {nextWorkout.title}</span>
                  </h2>
                  <p>{nextWorkout.focus}.</p>
                  <CycleDots done={cycleDone} />
                  <p className="done-next-note">
                    Sem dia fixo: quando puder, é só começar o próximo. Descanse 1 dia depois do 3º e do 5º treino.
                    {pos.week >= PLAN_WEEKS ? ' Você concluiu o plano e está em manutenção.' : ''}
                  </p>
                </>
              )}
            </section>

            <div className="done-actions">
              <button type="button" className="btn btn-primary btn-hero" onClick={onHome}>
                Voltar ao início <ArrowRight size={20} />
              </button>
              <button type="button" className="btn btn-secondary btn-block" onClick={onProgress}>
                <BarChart3 size={19} /> Ver meu progresso
              </button>
            </div>
          </div>
        </RubberScroll>
      </div>
    </div>
  );
}
