/**
 * Regras do plano: progressão dupla, posição no ciclo, resumo semanal e projeção.
 * Módulo puro (sem IndexedDB, React ou Supabase) para ser testado contra os casos da planilha.
 */
import {
  PLAN_WEEKS,
  WORKOUTS_PER_WEEK,
  canonicalItem,
  effectiveSets,
  workoutByNumber,
  type WorkoutItem,
} from './catalog';
import type {
  LocalProfile,
  Measurement,
  PlanClosure,
  SessionExercise,
  SetLog,
  WorkoutKind,
  WorkoutSession,
} from './types';

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function isAlive<T extends { deletedAt?: string | null }>(row: T): boolean {
  return !row.deletedAt;
}

export function sessionLogs(sessionId: string, logs: SetLog[]): SetLog[] {
  return logs
    .filter((l) => l.sessionId === sessionId && !l.deletedAt)
    .sort((a, b) => a.setIndex - b.setIndex);
}

export function slotLogs(sessionId: string, exerciseId: string, logs: SetLog[]): SetLog[] {
  return logs
    .filter((l) => l.sessionId === sessionId && l.exerciseId === exerciseId && !l.deletedAt)
    .sort((a, b) => a.setIndex - b.setIndex);
}

/** Sessões concluídas, da mais recente para a mais antiga. */
export function completedSessions(sessions: WorkoutSession[]): WorkoutSession[] {
  return sessions
    .filter((s) => s.status === 'completed' && !s.deletedAt)
    .sort((a, b) => {
      const byDate = (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt);
      return byDate !== 0 ? byDate : b.createdAt.localeCompare(a.createdAt);
    });
}

export interface SlotPerformance {
  session: WorkoutSession;
  logs: SetLog[];
}

/** Última execução concluída de um lugar do plano (treino + exercício). */
export function lastSlotPerformance(
  sessions: WorkoutSession[],
  logs: SetLog[],
  workoutNumber: number,
  exerciseId: string,
): SlotPerformance | null {
  for (const session of completedSessions(sessions)) {
    if (session.workoutNumber !== workoutNumber) continue;
    if (!session.exercises.some((ex) => ex.exerciseId === exerciseId)) continue;
    const performed = slotLogs(session.id, exerciseId, logs);
    if (performed.length > 0) return { session, logs: performed };
  }
  return null;
}

export interface TargetResult {
  weight: number | null;
  reps: number;
  allTop: boolean;
  /** true quando a semana é deload e a carga foi mantida de propósito. */
  deload: boolean;
}

/**
 * Progressão dupla — espelha as colunas "Peso alvo" e "Reps alvo" da planilha:
 *  - todas as séries (canonicalSets) com reps >= topo da faixa → +2,5 kg e reps voltam ao mínimo;
 *  - senão → mantém a maior carga e sobe a meta de reps em 1, limitada ao topo;
 *  - semana 7 (deload) → mantém a carga e a melhor execução, sem aumentar peso.
 * O alvo de séries usado na comparação é sempre o do treino completo (n_sets da planilha).
 */
export function computeTargetForSlot(
  canonical: Pick<WorkoutItem, 'sets' | 'low' | 'high'>,
  week: number,
  historyLogs: Pick<SetLog, 'weight' | 'reps'>[],
): TargetResult {
  if (historyLogs.length === 0) {
    return { weight: null, reps: canonical.low, allTop: false, deload: false };
  }

  const maxWeight = Math.max(...historyLogs.map((l) => l.weight));
  const maxReps = Math.max(...historyLogs.map((l) => l.reps));
  const topSets = historyLogs.filter((l) => l.reps >= canonical.high).length;
  const allTop = topSets >= canonical.sets;

  if (week === 7) {
    const reps = clamp(Math.min(maxReps, canonical.high), canonical.low, canonical.high);
    return { weight: round1(maxWeight), reps, allTop, deload: true };
  }

  if (allTop) {
    return { weight: round1(maxWeight + 2.5), reps: canonical.low, allTop, deload: false };
  }

  return {
    weight: round1(maxWeight),
    reps: Math.min(maxReps + 1, canonical.high),
    allTop: false,
    deload: false,
  };
}

/** Monta o retrato dos exercícios de uma sessão (alvos já calculados). */
export function buildSessionExercises(
  week: number,
  workoutNumber: number,
  kind: WorkoutKind,
  sessions: WorkoutSession[],
  logs: SetLog[],
): SessionExercise[] {
  const workout = workoutByNumber(workoutNumber);
  const items = kind === 'full' ? workout.items : workout.planB;

  return items.map((planned) => {
    const canonical = canonicalItem(workoutNumber, planned.exerciseId) ?? planned;
    const history = lastSlotPerformance(sessions, logs, workoutNumber, planned.exerciseId);
    const target = computeTargetForSlot(canonical, week, history?.logs ?? []);
    return {
      exerciseId: planned.exerciseId,
      performedId: planned.exerciseId,
      performedName: '',
      swapped: false,
      sets: effectiveSets(planned.sets, week),
      low: planned.low,
      high: planned.high,
      targetWeight: target.weight,
      // O alvo de reps é calculado pela faixa do treino completo; no Plano B ele é
      // acomodado dentro da faixa específica daquele treino.
      targetReps: clamp(target.reps, planned.low, planned.high),
      canonicalSets: canonical.sets,
      canonicalLow: canonical.low,
      canonicalHigh: canonical.high,
    };
  });
}

export interface PlanPosition {
  week: number;
  workoutNumber: number;
  completedCount: number;
  planFinished: boolean;
  cycle: number;
  completedInWeek: number;
  /** Treinos pulados por semanas encerradas antes dos 5 treinos. */
  skippedCount: number;
}

/**
 * A "semana" é um ciclo de 5 treinos; não existe dia fixo. Quando uma semana é
 * encerrada antes dos 5 treinos (ex.: feriado), os treinos que faltaram contam como
 * crédito para avançar o ciclo, mas `completedCount` continua contando só os feitos.
 */
export function planPosition(sessions: WorkoutSession[], closures: PlanClosure[] = []): PlanPosition {
  const count = completedSessions(sessions).length;
  const skipped = closures
    .filter((c) => !c.deletedAt)
    .reduce((sum, c) => sum + c.skipped, 0);
  const credited = count + skipped;
  const cycle = Math.floor(credited / WORKOUTS_PER_WEEK) + 1;
  const completedInWeek = credited % WORKOUTS_PER_WEEK;
  return {
    week: Math.min(PLAN_WEEKS, cycle),
    workoutNumber: completedInWeek + 1,
    completedCount: count,
    completedInWeek,
    skippedCount: skipped,
    planFinished: credited >= PLAN_WEEKS * WORKOUTS_PER_WEEK,
    cycle,
  };
}

export function activeSession(sessions: WorkoutSession[]): WorkoutSession | null {
  const active = sessions
    .filter((s) => s.status === 'active' && !s.deletedAt)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return active[0] ?? null;
}

export function sessionTotals(
  session: WorkoutSession,
  logs: SetLog[],
): { setsDone: number; setsPlanned: number; volume: number; exercisesDone: number } {
  const mine = sessionLogs(session.id, logs);
  const setsPlanned = session.exercises.reduce((sum, ex) => sum + ex.sets, 0);
  const exercisesDone = session.exercises.filter(
    (ex) => slotLogs(session.id, ex.exerciseId, logs).length >= ex.sets,
  ).length;
  return {
    setsDone: mine.length,
    setsPlanned,
    volume: round1(mine.reduce((sum, l) => sum + l.weight * l.reps, 0)),
    exercisesDone,
  };
}

export type WeekStatus = '—' | 'Completa' | 'Encerrada' | 'Parcial' | 'Perdida';

export interface WeekSummary {
  week: number;
  workouts: number;
  pct: number;
  volume: number;
  avgSleep: number | null;
  avgEnergy: number | null;
  status: WeekStatus;
  /** true quando a semana foi encerrada manualmente antes dos 5 treinos. */
  closed: boolean;
  /** Treinos pulados no encerramento antecipado (0 quando não houve). */
  skipped: number;
}

export function summarizeWeeks(
  sessions: WorkoutSession[],
  logs: SetLog[],
  closures: PlanClosure[] = [],
): WeekSummary[] {
  const completed = completedSessions(sessions);
  const closureByCycle = new Map<number, PlanClosure>();
  for (const c of closures) {
    if (c.deletedAt) continue;
    const prev = closureByCycle.get(c.cycle);
    if (!prev || c.updatedAt.localeCompare(prev.updatedAt) > 0) closureByCycle.set(c.cycle, c);
  }
  const out: WeekSummary[] = [];

  for (let week = 1; week <= PLAN_WEEKS; week++) {
    const mine = completed.filter((s) => s.planWeek === week);
    const ids = new Set(mine.map((s) => s.id));
    const volume = round1(
      logs
        .filter((l) => ids.has(l.sessionId) && !l.deletedAt)
        .reduce((sum, l) => sum + l.weight * l.reps, 0),
    );
    const sleeps = mine.map((s) => s.sleepHours).filter((v): v is number => v != null);
    const energies = mine.map((s) => s.energy).filter((v): v is number => v != null);
    const workouts = mine.length;
    const closure = closureByCycle.get(week) ?? null;
    const closed = closure != null;
    const status: WeekStatus =
      workouts >= WORKOUTS_PER_WEEK
        ? 'Completa'
        : closed
          ? 'Encerrada'
          : workouts === 0
            ? '—'
            : workouts >= 2
              ? 'Parcial'
              : 'Perdida';
    out.push({
      week,
      workouts,
      pct: workouts / WORKOUTS_PER_WEEK,
      volume,
      avgSleep: sleeps.length ? sleeps.reduce((a, b) => a + b, 0) / sleeps.length : null,
      avgEnergy: energies.length ? energies.reduce((a, b) => a + b, 0) / energies.length : null,
      status,
      closed,
      skipped: closure?.skipped ?? 0,
    });
  }
  return out;
}

export interface SummaryTotals {
  workouts: number;
  pct: number;
  volume: number;
  avgSleep: number | null;
  avgEnergy: number | null;
}

export function summarizeTotals(weeks: WeekSummary[]): SummaryTotals {
  const workouts = weeks.reduce((sum, w) => sum + w.workouts, 0);
  const sleepWeeks = weeks.filter((w) => w.avgSleep != null);
  const energyWeeks = weeks.filter((w) => w.avgEnergy != null);
  return {
    workouts,
    pct: workouts / (PLAN_WEEKS * WORKOUTS_PER_WEEK),
    volume: round1(weeks.reduce((sum, w) => sum + w.volume, 0)),
    avgSleep: sleepWeeks.length
      ? sleepWeeks.reduce((sum, w) => sum + (w.avgSleep ?? 0), 0) / sleepWeeks.length
      : null,
    avgEnergy: energyWeeks.length
      ? energyWeeks.reduce((sum, w) => sum + (w.avgEnergy ?? 0), 0) / energyWeeks.length
      : null,
  };
}

export interface BodyRow {
  week: number;
  measurement: Measurement | null;
  date: string | null;
  weightKg: number | null;
  waistCm: number | null;
  imc: number | null;
  dWeight: number | null;
  dWaist: number | null;
  note: string;
}

export type WeeksToTarget = number | 'achieved' | 'stalled' | null;

export interface MeasurementStats {
  rows: BodyRow[];
  startWeight: number;
  startWeightEstimated: boolean;
  startWaist: number | null;
  currentWeight: number | null;
  currentWeek: number | null;
  intervals: number | null;
  rate: number | null;
  projectedWeek12: number | null;
  weeksToTarget: WeeksToTarget;
  totalLoss: number | null;
  targetWeight: number;
}

export function latestMeasurementsByWeek(measurements: Measurement[]): Map<number, Measurement> {
  const map = new Map<number, Measurement>();
  for (const m of measurements) {
    if (m.deletedAt) continue;
    const prev = map.get(m.week);
    if (!prev || m.updatedAt.localeCompare(prev.updatedAt) > 0) map.set(m.week, m);
  }
  return map;
}

/**
 * Espelha a aba Corpo + a projeção da aba Resumo:
 *  - Peso inicial (semana 1) = medida da semana 1 ou o peso inicial do perfil (78 kg na planilha);
 *  - Semanas registradas = última semana com peso - 1 (as semanas são intervalos);
 *  - Ritmo = (atual - inicial) / intervalos (negativo quando está perdendo peso);
 *  - Projeção sem. 12 = atual + ritmo * (11 - intervalos) — mantém a tendência atual;
 *  - Semanas para a meta = arredondar((atual - meta) / -ritmo).
 *
 * Observação: a planilha original tinha o sinal invertido nessas duas últimas fórmulas
 * (subtraía o ritmo e dividia por ele), o que fazia a projeção subir para quem estava
 * emagrecendo e devolvia semanas negativas. Aqui a tendência é aplicada no sentido certo.
 */
export function measurementStats(measurements: Measurement[], profile: LocalProfile): MeasurementStats {
  const byWeek = latestMeasurementsByWeek(measurements);
  const week1 = byWeek.get(1) ?? null;
  const startWeight = week1?.weightKg ?? profile.startWeightKg;
  const startWeightEstimated = week1?.weightKg == null;
  const startWaist = week1?.waistCm ?? null;
  const height = profile.heightCm > 0 ? profile.heightCm / 100 : 1.75;

  let latestRow: Measurement | null = null;
  for (const m of byWeek.values()) {
    if (m.weightKg == null) continue;
    if (!latestRow || m.week > latestRow.week) latestRow = m;
  }

  const currentWeight = latestRow?.weightKg ?? null;
  const currentWeek = latestRow?.week ?? null;
  const intervals = latestRow ? latestRow.week - 1 : null;
  const rate =
    latestRow && intervals != null && intervals > 0 && latestRow.weightKg != null
      ? (latestRow.weightKg - startWeight) / intervals
      : null;
  const projectedWeek12 =
    latestRow && intervals != null && rate != null && latestRow.weightKg != null
      ? latestRow.weightKg + rate * (PLAN_WEEKS - 1 - intervals)
      : null;

  let weeksToTarget: WeeksToTarget = null;
  if (latestRow && latestRow.weightKg != null) {
    if (latestRow.weightKg <= profile.targetWeightKg) weeksToTarget = 'achieved';
    else if (rate != null && rate >= 0) weeksToTarget = 'stalled';
    else if (rate != null) {
      weeksToTarget = Math.max(0, Math.round((latestRow.weightKg - profile.targetWeightKg) / -rate));
    }
  }

  const rows: BodyRow[] = [];
  for (let week = 1; week <= PLAN_WEEKS; week++) {
    const m = byWeek.get(week) ?? null;
    const weightKg = m?.weightKg ?? null;
    const waistCm = m?.waistCm ?? null;
    rows.push({
      week,
      measurement: m,
      date: m?.date ?? null,
      weightKg,
      waistCm,
      imc: weightKg != null ? round1(weightKg / (height * height)) : null,
      dWeight: weightKg != null ? round1(weightKg - startWeight) : null,
      dWaist: waistCm != null && startWaist != null ? round1(waistCm - startWaist) : null,
      note: m?.note ?? '',
    });
  }

  return {
    rows,
    startWeight,
    startWeightEstimated,
    startWaist,
    currentWeight,
    currentWeek,
    intervals,
    rate,
    projectedWeek12,
    weeksToTarget,
    totalLoss: currentWeight != null ? round1(startWeight - currentWeight) : null,
    targetWeight: profile.targetWeightKg,
  };
}
