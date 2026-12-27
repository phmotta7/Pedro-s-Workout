import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { WORKOUTS, effectiveSets, phaseForWeek, workoutByNumber } from '../src/lib/catalog';
import {
  buildSessionExercises,
  computeTargetForSlot,
  lastSlotPerformance,
  measurementStats,
  planPosition,
  summarizeTotals,
  summarizeWeeks,
} from '../src/lib/progression';
import type {
  LocalProfile,
  Measurement,
  PlanClosure,
  SessionExercise,
  SetLog,
  WorkoutKind,
  WorkoutSession,
} from '../src/lib/types';

const NOW = '2026-12-19T12:00:00.000Z';

function exercisesFor(workoutNumber: number, kind: WorkoutKind): SessionExercise[] {
  const workout = workoutByNumber(workoutNumber);
  const items = kind === 'plan_b' ? workout.planB : workout.items;
  return items.map((i) => ({
    exerciseId: i.exerciseId,
    performedId: i.exerciseId,
    performedName: '',
    swapped: false,
    sets: i.sets,
    low: i.low,
    high: i.high,
    targetWeight: null,
    targetReps: i.low,
    canonicalSets: i.sets,
    canonicalLow: i.low,
    canonicalHigh: i.high,
  }));
}

function makeSession(overrides: Partial<WorkoutSession> & { id: string }): WorkoutSession {
  const merged: WorkoutSession = {
    workoutNumber: 1,
    planWeek: 1,
    kind: 'full' as WorkoutKind,
    status: 'completed',
    startedAt: NOW,
    completedAt: NOW,
    sleepHours: null,
    energy: null,
    note: '',
    exercises: [],
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
    ...overrides,
  };
  if (merged.exercises.length === 0) {
    merged.exercises = exercisesFor(merged.workoutNumber, merged.kind);
  }
  return merged;
}

function makeLog(
  overrides: Partial<SetLog> & { id: string; sessionId: string; exerciseId: string; setIndex: number; weight: number; reps: number },
): SetLog {
  return {
    performedId: overrides.exerciseId,
    performedName: 'Exercício',
    targetWeight: null,
    targetReps: 0,
    completedAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
    ...overrides,
  };
}

function makeProfile(overrides: Partial<LocalProfile> = {}): LocalProfile {
  return {
    userId: 'user-1',
    email: 'pedro@example.com',
    displayName: 'Pedro',
    heightCm: 175,
    startWeightKg: 78,
    targetWeightKg: 72,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeMeasurement(overrides: Partial<Measurement> & { id: string; week: number }): Measurement {
  return {
    date: NOW.slice(0, 10),
    weightKg: null,
    waistCm: null,
    note: '',
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
    ...overrides,
  };
}

function makeClosure(overrides: Partial<PlanClosure> & { id: string }): PlanClosure {
  return {
    cycle: 1,
    planWeek: 1,
    skipped: 2,
    closedAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
    ...overrides,
  };
}

describe('catálogo do plano', () => {
  it('tem 5 treinos na ordem e 28 exercícios únicos', () => {
    assert.equal(WORKOUTS.length, 5);
    assert.deepEqual(
      WORKOUTS.map((w) => w.number),
      [1, 2, 3, 4, 5],
    );
    const ids = new Set<string>();
    for (const w of WORKOUTS) {
      for (const item of [...w.items, ...w.planB]) ids.add(item.exerciseId);
    }
    assert.equal(ids.size, 28);
    assert.equal(workoutByNumber(1).title, 'Empurrar');
    assert.equal(workoutByNumber(5).title, 'Parte inferior');
  });

  it('séries efetivas seguem a fase (base, volume, deload)', () => {
    assert.equal(effectiveSets(3, 1), 2);
    assert.equal(effectiveSets(2, 1), 2);
    assert.equal(effectiveSets(3, 2), 2);
    assert.equal(effectiveSets(3, 3), 3);
    assert.equal(effectiveSets(3, 6), 3);
    assert.equal(effectiveSets(3, 7), 2);
    assert.equal(effectiveSets(2, 7), 1);
    assert.equal(effectiveSets(1, 7), 1);
    assert.equal(effectiveSets(3, 8), 3);
    assert.equal(effectiveSets(3, 12), 3);
    assert.equal(effectiveSets(3, 13), 3);
  });

  it('fases e RIR por semana', () => {
    assert.equal(phaseForWeek(1).key, 'base');
    assert.equal(phaseForWeek(2).rir, 'RIR 3–4');
    assert.equal(phaseForWeek(3).key, 'volume');
    assert.equal(phaseForWeek(6).rir, 'RIR 2');
    assert.equal(phaseForWeek(7).key, 'deload');
    assert.equal(phaseForWeek(7).rir, 'RIR 3');
    assert.equal(phaseForWeek(8).key, 'intense');
    assert.equal(phaseForWeek(12).rir, 'RIR 1–2');
    assert.equal(phaseForWeek(13).key, 'extra');
  });
});

describe('progressão dupla (computeTargetForSlot)', () => {
  const supino = { sets: 3, low: 6, high: 10 };

  it('primeira vez não define carga e usa o mínimo de reps', () => {
    assert.deepEqual(computeTargetForSlot(supino, 1, []), { weight: null, reps: 6, allTop: false, deload: false });
  });

  it('mantém a carga e sobe 1 rep quando não bate o topo em todas as séries', () => {
    const logs = [
      { weight: 40, reps: 10 },
      { weight: 40, reps: 9 },
      { weight: 40, reps: 8 },
    ];
    const r = computeTargetForSlot(supino, 3, logs);
    assert.equal(r.weight, 40);
    assert.equal(r.reps, 10); // 9 + 1, limitado ao topo 10
    assert.equal(r.allTop, false);
  });

  it('conta apenas séries no topo: 2 de 3 séries não sobem carga', () => {
    const logs = [
      { weight: 40, reps: 10 },
      { weight: 40, reps: 10 },
      { weight: 40, reps: 7 },
    ];
    const r = computeTargetForSlot(supino, 3, logs);
    assert.equal(r.weight, 40);
    assert.equal(r.reps, 10); // 7 + 1
    assert.equal(r.allTop, false);
  });

  it('todas as séries no topo sobem 2,5 kg e voltam ao mínimo de reps', () => {
    const logs = [
      { weight: 40, reps: 10 },
      { weight: 40, reps: 10 },
      { weight: 40, reps: 10 },
    ];
    assert.deepEqual(computeTargetForSlot(supino, 3, logs), {
      weight: 42.5,
      reps: 6,
      allTop: true,
      deload: false,
    });
  });

  it('usa a maior carga e o maior número de reps do histórico', () => {
    const logs = [
      { weight: 40, reps: 8 },
      { weight: 42.5, reps: 6 },
      { weight: 42.5, reps: 7 },
    ];
    const r = computeTargetForSlot(supino, 4, logs);
    assert.equal(r.weight, 42.5);
    assert.equal(r.reps, 9); // maior execução foi 8 reps → tenta 9
  });

  it('semana 7 (deload) mantém a carga e não aumenta peso mesmo com tudo no topo', () => {
    const logs = [
      { weight: 40, reps: 10 },
      { weight: 40, reps: 10 },
      { weight: 40, reps: 10 },
    ];
    const r = computeTargetForSlot(supino, 7, logs);
    assert.equal(r.weight, 40);
    assert.equal(r.reps, 10);
    assert.equal(r.deload, true);
    assert.equal(r.allTop, true);
  });

  it('semana 7 limita a meta de reps à faixa do exercício', () => {
    const logs = [
      { weight: 60, reps: 9 },
      { weight: 60, reps: 8 },
    ];
    const r = computeTargetForSlot(supino, 7, logs);
    assert.equal(r.weight, 60);
    assert.equal(r.reps, 9);
    assert.equal(r.deload, true);
  });

  it('arredonda a carga para 1 casa decimal', () => {
    const logs = [
      { weight: 41.1, reps: 10 },
      { weight: 41.1, reps: 10 },
      { weight: 41.1, reps: 10 },
    ];
    assert.equal(computeTargetForSlot(supino, 3, logs).weight, 43.6);
  });
});

describe('montagem da sessão e histórico (buildSessionExercises)', () => {
  it('primeira sessão: todos sem carga alvo, respeitando séries da semana 1', () => {
    const exerciseList = buildSessionExercises(1, 1, 'full', [], []);
    assert.equal(exerciseList.length, workoutByNumber(1).items.length);
    assert.equal(exerciseList[0].exerciseId, 'supino-reto-barra');
    assert.equal(exerciseList[0].sets, 2); // base: min(3, 2)
    assert.equal(exerciseList[0].targetWeight, null);
    assert.equal(exerciseList[0].targetReps, 6);
    assert.equal(exerciseList[3].sets, 2); // crucifixo já era 2
    assert.equal(exerciseList[0].canonicalSets, 3);
  });

  it('Plano B tem menos exercícios, conta séries próprias e limita reps à faixa do Plano B', () => {
    // Treino 1 concluído na semana 3 com tríceps na polia no topo (2 séries x 12 reps a 50 kg).
    const session = makeSession({
      id: 's-1',
      workoutNumber: 1,
      planWeek: 3,
      completedAt: '2026-12-10T12:00:00.000Z',
    });
    const logs: SetLog[] = [
      makeLog({ id: 'l-1', sessionId: 's-1', exerciseId: 'triceps-polia-corda', setIndex: 0, weight: 50, reps: 12 }),
      makeLog({ id: 'l-2', sessionId: 's-1', exerciseId: 'triceps-polia-corda', setIndex: 1, weight: 50, reps: 12 }),
    ];
    const planB = buildSessionExercises(3, 1, 'plan_b', [session], logs);
    const planBIds = workoutByNumber(1).planB.map((i) => i.exerciseId);
    assert.deepEqual(
      planB.map((e) => e.exerciseId),
      planBIds,
    );
    const triceps = planB.find((e) => e.exerciseId === 'triceps-polia-corda')!;
    // No treino completo a faixa é 10–12 e o canônico tem 2 séries → subiu para 52,5 kg e reps 10.
    // No Plano B a faixa é 12–15 → a meta de reps é acomodada para 12.
    assert.equal(triceps.targetWeight, 52.5);
    assert.equal(triceps.targetReps, 12);
    assert.equal(triceps.low, 12);
    assert.equal(triceps.high, 15);
    assert.equal(triceps.canonicalSets, 2);
    assert.equal(triceps.canonicalHigh, 12);
  });

  it('Plano B na semana 1 usa séries ajustadas pela fase', () => {
    const planB = buildSessionExercises(1, 5, 'plan_b', [], []);
    for (const ex of planB) {
      const planned = workoutByNumber(5).planB.find((i) => i.exerciseId === ex.exerciseId)!;
      assert.equal(ex.sets, effectiveSets(planned.sets, 1));
    }
  });

  it('histórico ignora sessões ativas, descartadas e apagadas, e usa a concluída mais recente', () => {
    const older = makeSession({ id: 'old', workoutNumber: 1, planWeek: 1, completedAt: '2026-12-01T12:00:00.000Z' });
    const newer = makeSession({ id: 'new', workoutNumber: 1, planWeek: 2, completedAt: '2026-12-08T12:00:00.000Z' });
    const active = makeSession({
      id: 'active',
      workoutNumber: 1,
      status: 'active',
      completedAt: null,
      startedAt: '2026-12-12T12:00:00.000Z',
      updatedAt: '2026-12-12T12:00:00.000Z',
    });
    const discarded = makeSession({
      id: 'discarded',
      workoutNumber: 1,
      status: 'discarded',
      completedAt: '2026-12-11T12:00:00.000Z',
    });
    const deleted = makeSession({
      id: 'deleted',
      workoutNumber: 1,
      completedAt: '2026-12-10T12:00:00.000Z',
      deletedAt: '2026-12-10T13:00:00.000Z',
    });
    const otherWorkout = makeSession({
      id: 'other',
      workoutNumber: 2,
      completedAt: '2026-12-13T12:00:00.000Z',
    });

    const logs: SetLog[] = [
      // antigo: tudo no topo → subiria para 42,5
      makeLog({ id: 'a1', sessionId: 'old', exerciseId: 'supino-reto-barra', setIndex: 0, weight: 40, reps: 10 }),
      makeLog({ id: 'a2', sessionId: 'old', exerciseId: 'supino-reto-barra', setIndex: 1, weight: 40, reps: 10 }),
      makeLog({ id: 'a3', sessionId: 'old', exerciseId: 'supino-reto-barra', setIndex: 2, weight: 40, reps: 10 }),
      // recente: 3 séries a 42,5 com 7 reps → mantém 42,5 e sobe para 8
      makeLog({ id: 'b1', sessionId: 'new', exerciseId: 'supino-reto-barra', setIndex: 0, weight: 42.5, reps: 7 }),
      makeLog({ id: 'b2', sessionId: 'new', exerciseId: 'supino-reto-barra', setIndex: 1, weight: 42.5, reps: 7 }),
      makeLog({ id: 'b3', sessionId: 'new', exerciseId: 'supino-reto-barra', setIndex: 2, weight: 42.5, reps: 7 }),
      // sessões que não devem contar
      makeLog({ id: 'c1', sessionId: 'active', exerciseId: 'supino-reto-barra', setIndex: 0, weight: 80, reps: 12 }),
      makeLog({ id: 'c2', sessionId: 'discarded', exerciseId: 'supino-reto-barra', setIndex: 0, weight: 90, reps: 12 }),
      makeLog({ id: 'c3', sessionId: 'deleted', exerciseId: 'supino-reto-barra', setIndex: 0, weight: 100, reps: 12 }),
      // log apagado dentro da sessão recente
      makeLog({ id: 'b4', sessionId: 'new', exerciseId: 'supino-reto-barra', setIndex: 3, weight: 99, reps: 15, deletedAt: NOW }),
    ];

    const last = lastSlotPerformance([older, newer, active, discarded, deleted, otherWorkout], logs, 1, 'supino-reto-barra');
    assert.equal(last?.session.id, 'new');
    assert.equal(last?.logs.length, 3);

    const built = buildSessionExercises(3, 1, 'full', [older, newer, active, discarded, deleted, otherWorkout], logs);
    const supino = built.find((e) => e.exerciseId === 'supino-reto-barra')!;
    assert.equal(supino.targetWeight, 42.5);
    assert.equal(supino.targetReps, 8);
  });

  it('progressão é por lugar do plano: troca de exercício não zera o histórico', () => {
    const session = makeSession({ id: 's-swap', workoutNumber: 1, planWeek: 3 });
    const logs = [
      // supino-reto-barra foi trocado por supino-reto-maquina, mas o log guarda o lugar (exerciseId)
      makeLog({
        id: 'swap-1',
        sessionId: 's-swap',
        exerciseId: 'supino-reto-barra',
        performedId: 'supino-reto-maquina',
        performedName: 'Supino reto na máquina',
        setIndex: 0,
        weight: 60,
        reps: 10,
      }),
      makeLog({
        id: 'swap-2',
        sessionId: 's-swap',
        exerciseId: 'supino-reto-barra',
        performedId: 'supino-reto-maquina',
        performedName: 'Supino reto na máquina',
        setIndex: 1,
        weight: 60,
        reps: 10,
      }),
      makeLog({
        id: 'swap-3',
        sessionId: 's-swap',
        exerciseId: 'supino-reto-barra',
        performedId: 'supino-reto-maquina',
        performedName: 'Supino reto na máquina',
        setIndex: 2,
        weight: 60,
        reps: 10,
      }),
    ];
    const built = buildSessionExercises(4, 1, 'full', [session], logs);
    const slot = built.find((e) => e.exerciseId === 'supino-reto-barra')!;
    assert.equal(slot.targetWeight, 62.5);
    assert.equal(slot.targetReps, 6);
  });
});

describe('posição no plano (planPosition)', () => {
  const completed = (n: number, extra: Partial<WorkoutSession> = {}) =>
    makeSession({ id: `c-${n}`, ...extra });

  it('sem treinos: semana 1, treino 1', () => {
    const pos = planPosition([]);
    assert.equal(pos.week, 1);
    assert.equal(pos.workoutNumber, 1);
    assert.equal(pos.completedCount, 0);
    assert.equal(pos.completedInWeek, 0);
    assert.equal(pos.planFinished, false);
    assert.equal(pos.cycle, 1);
  });

  it('cada 5 treinos concluídos avançam uma semana', () => {
    const four = planPosition([1, 2, 3, 4].map((n) => completed(n)));
    assert.equal(four.week, 1);
    assert.equal(four.workoutNumber, 5);
    assert.equal(four.completedInWeek, 4);

    const five = planPosition([1, 2, 3, 4, 5].map((n) => completed(n)));
    assert.equal(five.week, 2);
    assert.equal(five.workoutNumber, 1);
    assert.equal(five.completedInWeek, 0);
    assert.equal(five.cycle, 2);
  });

  it('Plano B conta como o treino numerado e avança o ciclo', () => {
    const sessions = [
      completed(1, { workoutNumber: 1 }),
      completed(2, { workoutNumber: 2, kind: 'plan_b' }),
      completed(3, { workoutNumber: 3 }),
      completed(4, { workoutNumber: 4, kind: 'plan_b' }),
      completed(5, { workoutNumber: 5, kind: 'plan_b' }),
    ];
    const pos = planPosition(sessions);
    assert.equal(pos.completedCount, 5);
    assert.equal(pos.week, 2);
    assert.equal(pos.workoutNumber, 1);
  });

  it('ignora sessões ativas, descartadas e apagadas', () => {
    const sessions = [
      completed(1),
      completed(2),
      makeSession({ id: 'x-active', status: 'active' }),
      makeSession({ id: 'x-discarded', status: 'discarded' }),
      completed(3, { deletedAt: NOW }),
    ];
    const pos = planPosition(sessions);
    assert.equal(pos.completedCount, 2);
    assert.equal(pos.workoutNumber, 3);
    assert.equal(pos.week, 1);
  });

  it('termina em 60 treinos (12 semanas x 5) e continua em ciclos depois', () => {
    const sixty = planPosition(Array.from({ length: 60 }, (_, i) => completed(i)));
    assert.equal(sixty.completedCount, 60);
    assert.equal(sixty.week, 12);
    assert.equal(sixty.workoutNumber, 1);
    assert.equal(sixty.planFinished, true);
    assert.equal(sixty.cycle, 13);

    const sixtyThree = planPosition(Array.from({ length: 63 }, (_, i) => completed(i)));
    assert.equal(sixtyThree.week, 12);
    assert.equal(sixtyThree.workoutNumber, 4);
    assert.equal(sixtyThree.planFinished, true);
    assert.equal(sixtyThree.cycle, 13);
  });

  it('encerrar a semana com 3 de 5 treinos avança para a semana seguinte sem apagar os feitos', () => {
    const three = [1, 2, 3].map((n) => completed(n, { planWeek: 1 }));
    const closure = makeClosure({ id: 'close-w1', cycle: 1, planWeek: 1, skipped: 2 });

    const pos = planPosition(three, [closure]);
    assert.equal(pos.week, 2);
    assert.equal(pos.workoutNumber, 1);
    assert.equal(pos.completedCount, 3);
    assert.equal(pos.completedInWeek, 0);
    assert.equal(pos.skippedCount, 2);
    assert.equal(pos.cycle, 2);
    assert.equal(pos.planFinished, false);

    // O primeiro treino da semana 2 já segue o ciclo novo.
    const next = planPosition([...three, completed(4, { planWeek: 2, workoutNumber: 1 })], [closure]);
    assert.equal(next.week, 2);
    assert.equal(next.workoutNumber, 2);
    assert.equal(next.completedInWeek, 1);
    assert.equal(next.completedCount, 4);
  });

  it('encerramentos apagados não contam e encerrar a semana 12 conclui o plano', () => {
    const deleted = makeClosure({ id: 'old', deletedAt: NOW });
    const pos = planPosition([1, 2, 3].map((n) => completed(n)), [deleted]);
    assert.equal(pos.week, 1);
    assert.equal(pos.workoutNumber, 4);

    // 11 semanas completas (55) + 3 da semana 12 + 2 pulados = 60 créditos.
    const sessions = Array.from({ length: 58 }, (_, i) => completed(i, { planWeek: Math.min(12, Math.floor(i / 5) + 1) }));
    const closure = makeClosure({ id: 'close-w12', cycle: 12, planWeek: 12, skipped: 2 });
    const finished = planPosition(sessions, [closure]);
    assert.equal(finished.planFinished, true);
    assert.equal(finished.week, 12);
    assert.equal(finished.cycle, 13);
    assert.equal(finished.workoutNumber, 1);
    assert.equal(finished.completedCount, 58);
    assert.equal(finished.skippedCount, 2);
  });
});

describe('resumo semanal (summarizeWeeks / summarizeTotals)', () => {
  function buildHistory() {
    const sessions: WorkoutSession[] = [
      // Semana 1: 5 treinos completos (um deles Plano B)
      ...[1, 2, 3, 4, 5].map((n) =>
        makeSession({
          id: `w1-${n}`,
          workoutNumber: n,
          planWeek: 1,
          kind: n === 5 ? 'plan_b' : 'full',
          completedAt: `2026-12-0${n}T10:00:00.000Z`,
          sleepHours: n <= 3 ? 7 : 8,
          energy: n <= 3 ? 4 : 5,
        }),
      ),
      // Semana 2: 2 treinos
      makeSession({ id: 'w2-1', workoutNumber: 1, planWeek: 2, completedAt: '2026-12-10T10:00:00.000Z', sleepHours: 6, energy: 3 }),
      makeSession({ id: 'w2-2', workoutNumber: 2, planWeek: 2, completedAt: '2026-12-11T10:00:00.000Z' }),
      // Semana 3: 1 treino
      makeSession({ id: 'w3-1', workoutNumber: 1, planWeek: 3, completedAt: '2026-12-15T10:00:00.000Z' }),
      // Sessões que não podem contar
      makeSession({ id: 'active', workoutNumber: 2, planWeek: 3, status: 'active', completedAt: null, sleepHours: 12 }),
      makeSession({ id: 'discarded', workoutNumber: 2, planWeek: 3, status: 'discarded' }),
      makeSession({ id: 'deleted', workoutNumber: 2, planWeek: 3, deletedAt: NOW }),
    ];
    const logs: SetLog[] = [
      makeLog({ id: 'l1', sessionId: 'w1-1', exerciseId: 'supino-reto-barra', setIndex: 0, weight: 40, reps: 10 }),
      makeLog({ id: 'l2', sessionId: 'w1-1', exerciseId: 'supino-reto-barra', setIndex: 1, weight: 40, reps: 10 }),
      makeLog({ id: 'l3', sessionId: 'w1-2', exerciseId: 'puxada-alta', setIndex: 0, weight: 50, reps: 10 }),
      makeLog({ id: 'l4', sessionId: 'w1-5', exerciseId: 'agachamento-smith', setIndex: 0, weight: 30, reps: 10 }),
      makeLog({ id: 'l5', sessionId: 'w2-1', exerciseId: 'supino-reto-barra', setIndex: 0, weight: 42.5, reps: 8 }),
      makeLog({ id: 'l6', sessionId: 'active', exerciseId: 'supino-reto-barra', setIndex: 0, weight: 100, reps: 10 }),
      makeLog({ id: 'l7', sessionId: 'w1-1', exerciseId: 'supino-reto-barra', setIndex: 2, weight: 100, reps: 10, deletedAt: NOW }),
    ];
    return { sessions, logs };
  }

  it('calcula treinos, status, volume e médias por semana', () => {
    const { sessions, logs } = buildHistory();
    const weeks = summarizeWeeks(sessions, logs);
    assert.equal(weeks.length, 12);

    assert.equal(weeks[0].workouts, 5);
    assert.equal(weeks[0].pct, 1);
    assert.equal(weeks[0].status, 'Completa');
    assert.equal(weeks[0].volume, 400 + 400 + 500 + 300); // 4 logs válidos (o apagado não conta)
    assert.equal(weeks[0].avgSleep, (7 * 3 + 8 * 2) / 5);
    assert.equal(weeks[0].avgEnergy, (4 * 3 + 5 * 2) / 5);

    assert.equal(weeks[1].workouts, 2);
    assert.equal(weeks[1].status, 'Parcial');
    assert.equal(weeks[1].volume, 340);
    assert.equal(weeks[1].avgSleep, 6);
    assert.equal(weeks[1].avgEnergy, 3);

    assert.equal(weeks[2].workouts, 1);
    assert.equal(weeks[2].status, 'Perdida');
    assert.equal(weeks[2].avgSleep, null);

    assert.equal(weeks[3].workouts, 0);
    assert.equal(weeks[3].status, '—');
    assert.equal(weeks[3].pct, 0);
  });

  it('semana encerrada antes do fim aparece como Encerrada e mantém os treinos feitos', () => {
    const sessions = [
      ...[1, 2, 3].map((n) => makeSession({ id: `w1-${n}`, workoutNumber: n, planWeek: 1 })),
      makeSession({ id: 'w2-1', workoutNumber: 1, planWeek: 2 }),
      makeSession({ id: 'w2-2', workoutNumber: 2, planWeek: 2 }),
    ];
    const closure = makeClosure({ id: 'close-w1', cycle: 1, planWeek: 1, skipped: 2 });
    const weeks = summarizeWeeks(sessions, [], [closure]);

    assert.equal(weeks[0].workouts, 3);
    assert.equal(weeks[0].closed, true);
    assert.equal(weeks[0].skipped, 2);
    assert.equal(weeks[0].status, 'Encerrada');
    assert.equal(weeks[0].pct, 3 / 5);

    assert.equal(weeks[1].workouts, 2);
    assert.equal(weeks[1].closed, false);
    assert.equal(weeks[1].skipped, 0);
    assert.equal(weeks[1].status, 'Parcial');

    // Encerramento apagado volta a ser uma semana parcial comum.
    const reopened = summarizeWeeks(sessions, [], [{ ...closure, deletedAt: NOW }]);
    assert.equal(reopened[0].closed, false);
    assert.equal(reopened[0].status, 'Parcial');
  });

  it('totais gerais: 8 treinos de 60, volume e médias das semanas com dados', () => {
    const { sessions, logs } = buildHistory();
    const totals = summarizeTotals(summarizeWeeks(sessions, logs));
    assert.equal(totals.workouts, 8);
    assert.equal(totals.pct, 8 / 60);
    assert.equal(totals.volume, 1600 + 340);
    assert.equal(totals.avgSleep, (7.4 + 6) / 2);
    assert.equal(totals.avgEnergy, (4.4 + 3) / 2);
  });
});

describe('corpo e projeção (measurementStats)', () => {
  it('sem medidas: peso inicial vem do perfil e não há projeção', () => {
    const stats = measurementStats([], makeProfile());
    assert.equal(stats.startWeight, 78);
    assert.equal(stats.startWeightEstimated, true);
    assert.equal(stats.currentWeight, null);
    assert.equal(stats.currentWeek, null);
    assert.equal(stats.intervals, null);
    assert.equal(stats.rate, null);
    assert.equal(stats.projectedWeek12, null);
    assert.equal(stats.weeksToTarget, null);
    assert.equal(stats.rows.length, 12);
    assert.equal(stats.rows[0].weightKg, null);
  });

  it('projeta a semana 12 mantendo o ritmo de perda e calcula semanas para a meta', () => {
    const measurements: Measurement[] = [
      makeMeasurement({ id: 'm1', week: 1, weightKg: 82, waistCm: 94 }),
      makeMeasurement({ id: 'm3', week: 3, weightKg: 80.6, waistCm: 92, note: 'bom sono' }),
    ];
    const stats = measurementStats(measurements, makeProfile({ startWeightKg: 78, targetWeightKg: 72 }));
    assert.equal(stats.startWeight, 82); // semana 1 registrada prevalece
    assert.equal(stats.startWeightEstimated, false);
    assert.equal(stats.startWaist, 94);
    assert.equal(stats.currentWeight, 80.6);
    assert.equal(stats.currentWeek, 3);
    assert.equal(stats.intervals, 2);
    assert.ok(stats.rate != null && Math.abs(stats.rate - -0.7) < 1e-9);
    assert.ok(stats.projectedWeek12 != null && Math.abs(stats.projectedWeek12 - 74.3) < 1e-9); // 80,6 - 0,7*9
    assert.equal(stats.weeksToTarget, 12); // (80,6 - 72) / 0,7 = 12,28 → 12
    assert.equal(stats.totalLoss, 1.4);
    assert.equal(stats.rows[0].dWeight, 0);
    assert.equal(stats.rows[2].dWeight, -1.4);
    assert.equal(stats.rows[2].dWaist, -2);
    assert.equal(stats.rows[2].imc, 26.3); // 80,6 / 1,75² = 26,32
    assert.equal(stats.rows[2].note, 'bom sono');
  });

  it('marca meta atingida quando o peso atual já está abaixo da meta', () => {
    const measurements = [
      makeMeasurement({ id: 'm1', week: 1, weightKg: 80 }),
      makeMeasurement({ id: 'm2', week: 6, weightKg: 71.8 }),
    ];
    const stats = measurementStats(measurements, makeProfile());
    assert.equal(stats.weeksToTarget, 'achieved');
    assert.ok(stats.projectedWeek12 != null && stats.projectedWeek12 < 71.8);
  });

  it('marca sem ritmo de perda quando o peso estabiliza ou sobe', () => {
    const stable = measurementStats(
      [makeMeasurement({ id: 'm1', week: 1, weightKg: 80 }), makeMeasurement({ id: 'm2', week: 3, weightKg: 80 })],
      makeProfile(),
    );
    assert.equal(stable.rate, 0);
    assert.equal(stable.weeksToTarget, 'stalled');
    assert.equal(stable.projectedWeek12, 80);

    const gaining = measurementStats(
      [makeMeasurement({ id: 'm1', week: 1, weightKg: 80 }), makeMeasurement({ id: 'm2', week: 3, weightKg: 81 })],
      makeProfile(),
    );
    assert.equal(gaining.weeksToTarget, 'stalled');
    assert.equal(gaining.projectedWeek12, 85.5);
  });

  it('só com a semana 1 não há ritmo nem projeção', () => {
    const stats = measurementStats([makeMeasurement({ id: 'm1', week: 1, weightKg: 80, waistCm: 95 })], makeProfile());
    assert.equal(stats.currentWeight, 80);
    assert.equal(stats.intervals, 0);
    assert.equal(stats.rate, null);
    assert.equal(stats.projectedWeek12, null);
    assert.equal(stats.weeksToTarget, null);
    assert.equal(stats.totalLoss, 0);
  });

  it('ignora medidas apagadas e usa a versão mais recente da mesma semana', () => {
    const measurements = [
      makeMeasurement({ id: 'a', week: 1, weightKg: 80 }),
      makeMeasurement({ id: 'b', week: 3, weightKg: 78, updatedAt: '2026-12-12T10:00:00.000Z' }),
      makeMeasurement({ id: 'c', week: 3, weightKg: 77, updatedAt: '2026-12-13T10:00:00.000Z' }),
      makeMeasurement({ id: 'd', week: 5, weightKg: 70, deletedAt: NOW }),
    ];
    const stats = measurementStats(measurements, makeProfile());
    assert.equal(stats.currentWeight, 77);
    assert.equal(stats.currentWeek, 3);
    assert.equal(stats.rows[4].weightKg, null);
  });
});
