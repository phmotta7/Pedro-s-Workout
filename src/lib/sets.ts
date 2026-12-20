/**
 * Operações puras sobre as séries registradas de um exercício durante o treino:
 * editar, duplicar e apagar qualquer série, mantendo o `setIndex` sempre contínuo (0..n-1).
 * Módulo puro (sem IndexedDB/React) para ser testado em Node.
 */
import { effectiveSets, workoutByNumber } from './catalog';
import type { SessionExercise, SetLog, WorkoutSession } from './types';

export interface SetValues {
  weight: number;
  reps: number;
}

export interface SetsChange {
  /** Registros ativos (não apagados) depois da mudança, em ordem de setIndex. */
  active: SetLog[];
  /** Registros que precisam ser gravados: novo, editado, apagado e/ou reindexado. */
  writes: SetLog[];
}

function roundWeight(value: number): number {
  return Math.round(value * 10) / 10;
}

function activeSorted(logs: SetLog[]): SetLog[] {
  return logs
    .filter((l) => !l.deletedAt)
    .sort((a, b) => a.setIndex - b.setIndex || a.createdAt.localeCompare(b.createdAt));
}

/** Reescreve setIndex como 0..n-1; devolve os registros na ordem nova e os que mudaram. */
function reindex(list: SetLog[], now: string, extraWrites: SetLog[] = []): SetsChange {
  const active = list.map((log, index) =>
    log.setIndex === index ? log : { ...log, setIndex: index, updatedAt: now },
  );
  const writes = [...extraWrites];
  const written = new Set(writes.map((log) => log.id));
  for (let i = 0; i < active.length; i++) {
    const log = active[i];
    if (!written.has(log.id) && log !== list[i]) {
      writes.push(log);
      written.add(log.id);
    }
  }
  return { active, writes };
}

/** Edita carga e repetições de uma série registrada. */
export function editLogInSet(
  logs: SetLog[],
  logId: string,
  values: SetValues,
  now: string,
): SetsChange | null {
  const active = activeSorted(logs);
  const index = active.findIndex((l) => l.id === logId);
  if (index < 0) return null;
  const current = active[index];
  const weight = roundWeight(values.weight);
  const reps = Math.round(values.reps);
  if (current.weight === weight && current.reps === reps) {
    return { active, writes: [] };
  }
  const updated: SetLog = { ...current, weight, reps, updatedAt: now };
  const next = active.map((log, i) => (i === index ? updated : log));
  return { active: next, writes: [updated] };
}

/**
 * Duplica uma série logo depois da original.
 * Se `values` for informado, a série original também recebe esses valores (a cópia nasce com eles).
 */
export function duplicateLogInSet(
  logs: SetLog[],
  logId: string,
  newLogId: string,
  now: string,
  values?: SetValues,
): SetsChange | null {
  const active = activeSorted(logs);
  const index = active.findIndex((l) => l.id === logId);
  if (index < 0) return null;
  const source = active[index];

  let base = source;
  const extraWrites: SetLog[] = [];
  if (values) {
    const weight = roundWeight(values.weight);
    const reps = Math.round(values.reps);
    if (weight !== source.weight || reps !== source.reps) {
      base = { ...source, weight, reps, updatedAt: now };
      extraWrites.push(base);
    }
  }

  const copy: SetLog = {
    ...base,
    id: newLogId,
    setIndex: index + 1,
    completedAt: now,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  extraWrites.push(copy);

  const list = [...active];
  list[index] = base;
  list.splice(index + 1, 0, copy);
  return reindex(list, now, extraWrites);
}

/** Apaga (soft delete) uma série registrada; as seguintes voltam um índice. */
export function deleteLogFromSet(logs: SetLog[], logId: string, now: string): SetsChange | null {
  const active = activeSorted(logs);
  const index = active.findIndex((l) => l.id === logId);
  if (index < 0) return null;
  const removed: SetLog = { ...active[index], deletedAt: now, updatedAt: now };
  const list = active.filter((_, i) => i !== index);
  return reindex(list, now, [removed]);
}

/** Quantidade de séries do exercício depois de uma mudança: nunca abaixo do previsto na fase. */
export function setsAfterChange(baselineSets: number, activeCount: number): number {
  return Math.max(1, baselineSets, activeCount);
}

/** Séries previstas do lugar no plano para esta sessão (antes de duplicar/apagar). */
export function baselineSetsFor(
  session: Pick<WorkoutSession, 'workoutNumber' | 'planWeek' | 'kind'>,
  slot: Pick<SessionExercise, 'exerciseId'>,
): number {
  const workout = workoutByNumber(session.workoutNumber);
  const list = session.kind === 'plan_b' ? workout.planB : workout.items;
  const item = list.find((i) => i.exerciseId === slot.exerciseId);
  return item ? effectiveSets(item.sets, session.planWeek) : 1;
}

/** Devolve a sessão com o total de séries do exercício ajustado (ou a própria sessão se nada mudou). */
export function withSlotSets(
  session: WorkoutSession,
  slotIndex: number,
  sets: number,
  now: string,
): WorkoutSession {
  const slot = session.exercises[slotIndex];
  if (!slot || slot.sets === sets) return session;
  return {
    ...session,
    exercises: session.exercises.map((ex, i) => (i === slotIndex ? { ...ex, sets } : ex)),
    updatedAt: now,
  };
}
