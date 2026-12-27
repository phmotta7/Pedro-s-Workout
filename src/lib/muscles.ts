/**
 * Mapa muscular: agrupa séries e volume da semana por grupo muscular.
 * Módulo puro (sem React/IndexedDB) para ser testado em Node.
 */
import { WORKOUTS, effectiveSets } from './catalog';
import { completedSessions, planPosition, round1 } from './progression';
import type { PlanClosure, SetLog, WorkoutSession } from './types';

export type MuscleId =
  | 'peito'
  | 'ombros'
  | 'biceps'
  | 'triceps'
  | 'abdomen'
  | 'costas'
  | 'lombar'
  | 'gluteos'
  | 'quadriceps'
  | 'posterior'
  | 'panturrilha';

export interface MuscleGroupDef {
  id: MuscleId;
  label: string;
}

export const MUSCLE_GROUPS: MuscleGroupDef[] = [
  { id: 'peito', label: 'Peito' },
  { id: 'ombros', label: 'Ombros' },
  { id: 'biceps', label: 'Bíceps' },
  { id: 'triceps', label: 'Tríceps' },
  { id: 'abdomen', label: 'Abdômen' },
  { id: 'costas', label: 'Costas' },
  { id: 'lombar', label: 'Lombar' },
  { id: 'gluteos', label: 'Glúteos' },
  { id: 'quadriceps', label: 'Quadríceps' },
  { id: 'posterior', label: 'Posterior de coxa' },
  { id: 'panturrilha', label: 'Panturrilha' },
];

/** Crédito de cada série por grupo: 1 = músculo principal, 0,5 = músculo auxiliar. */
type MuscleCredit = Partial<Record<MuscleId, number>>;

/** Chaves = ids de ExerciseDef no catálogo (os 28 exercícios do plano). */
export const EXERCISE_MUSCLE_CREDIT: Record<string, MuscleCredit> = {
  'supino-reto-barra': { peito: 1, ombros: 0.5, triceps: 0.5 },
  'supino-inclinado-halteres': { peito: 1, ombros: 0.5, triceps: 0.5 },
  'desenvolvimento-halteres': { ombros: 1, triceps: 0.5 },
  'crucifixo-maquina': { peito: 1 },
  'elevacao-lateral-halteres': { ombros: 1 },
  'triceps-polia-corda': { triceps: 1 },
  'triceps-frances-halter': { triceps: 1 },
  'puxada-alta': { costas: 1, biceps: 0.5 },
  'remada-curvada-barra': { costas: 1, biceps: 0.5, lombar: 0.5 },
  'remada-unilateral-halter': { costas: 1, biceps: 0.5 },
  'crucifixo-inverso-maquina': { ombros: 1, costas: 0.5 },
  'rosca-direta-barra': { biceps: 1 },
  'rosca-martelo-halteres': { biceps: 1 },
  'agachamento-livre-barra': { quadriceps: 1, gluteos: 0.5, posterior: 0.5 },
  'terra-romeno-barra': { posterior: 1, gluteos: 0.5, lombar: 0.5 },
  'leg-press': { quadriceps: 1, gluteos: 0.5 },
  'cadeira-extensora': { quadriceps: 1 },
  'mesa-flexora': { posterior: 1 },
  'panturrilha-em-pe': { panturrilha: 1 },
  'supino-reto-maquina': { peito: 1, ombros: 0.5, triceps: 0.5 },
  'remada-baixa-polia': { costas: 1, biceps: 0.5 },
  'abdominal-maquina': { abdomen: 1 },
  'agachamento-smith': { quadriceps: 1, gluteos: 0.5, posterior: 0.5 },
  'agachamento-bulgaro': { quadriceps: 1, gluteos: 0.5 },
  'stiff-halteres': { posterior: 1, gluteos: 0.5, lombar: 0.5 },
  'cadeira-flexora': { posterior: 1 },
  'panturrilha-sentada': { panturrilha: 1 },
  'elevacao-pernas-barra': { abdomen: 1 },
};

export interface MuscleBalanceRow {
  id: MuscleId;
  label: string;
  /** Séries equivalentes feitas no ciclo atual (principal = 1, auxiliar = 0,5). */
  setsDone: number;
  /** Séries equivalentes planejadas para a semana na fase atual. */
  setsPlanned: number;
  /** Volume (kg × reps) ponderado pelas mesmas frações. */
  volumeKg: number;
  /** setsDone ÷ setsPlanned (0 quando não há nada planejado). */
  ratio: number;
}

function creditFor(exerciseId: string): MuscleCredit | undefined {
  return EXERCISE_MUSCLE_CREDIT[exerciseId];
}

function accumulate(
  acc: Record<MuscleId, { setsDone: number; setsPlanned: number; volumeKg: number }>,
  credit: MuscleCredit,
  field: 'setsDone' | 'setsPlanned' | 'volumeKg',
  value: number,
): void {
  for (const group of MUSCLE_GROUPS) {
    const share = credit[group.id];
    if (share) acc[group.id][field] += value * share;
  }
}

/** Treinos concluídos do ciclo/semana atual (os últimos `completedInWeek`). */
export function currentCycleSessions(
  sessions: WorkoutSession[],
  closures: PlanClosure[] = [],
): WorkoutSession[] {
  return completedSessions(sessions).slice(0, planPosition(sessions, closures).completedInWeek);
}

/**
 * Balanço por grupo muscular:
 *  - planejado: os 5 treinos do ciclo com as séries efetivas da fase (semana);
 *  - feito: séries registradas nos treinos concluídos do ciclo atual, atribuídas ao
 *    exercício realmente executado (`performedId`), então trocas contam no músculo certo.
 */
export function muscleBalance(
  sessions: WorkoutSession[],
  logs: SetLog[],
  week: number,
  closures: PlanClosure[] = [],
): MuscleBalanceRow[] {
  const acc = Object.fromEntries(
    MUSCLE_GROUPS.map((g) => [g.id, { setsDone: 0, setsPlanned: 0, volumeKg: 0 }]),
  ) as Record<MuscleId, { setsDone: number; setsPlanned: number; volumeKg: number }>;

  for (const workout of WORKOUTS) {
    for (const item of workout.items) {
      const credit = creditFor(item.exerciseId);
      if (!credit) continue;
      accumulate(acc, credit, 'setsPlanned', effectiveSets(item.sets, week));
    }
  }

  const cycleIds = new Set(currentCycleSessions(sessions, closures).map((s) => s.id));
  for (const log of logs) {
    if (log.deletedAt || !cycleIds.has(log.sessionId)) continue;
    const credit = creditFor(log.performedId) ?? creditFor(log.exerciseId);
    if (!credit) continue;
    accumulate(acc, credit, 'setsDone', 1);
    accumulate(acc, credit, 'volumeKg', log.weight * log.reps);
  }

  return MUSCLE_GROUPS.map((group) => {
    const row = acc[group.id];
    const setsDone = round1(row.setsDone);
    const setsPlanned = round1(row.setsPlanned);
    return {
      id: group.id,
      label: group.label,
      setsDone,
      setsPlanned,
      volumeKg: Math.round(row.volumeKg),
      ratio: setsPlanned > 0 ? row.setsDone / row.setsPlanned : 0,
    };
  });
}
