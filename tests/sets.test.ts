import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { effectiveSets, workoutByNumber } from '../src/lib/catalog';
import {
  baselineSetsFor,
  deleteLogFromSet,
  duplicateLogInSet,
  editLogInSet,
  setsAfterChange,
  withSlotSets,
} from '../src/lib/sets';
import type { SetLog, WorkoutSession } from '../src/lib/types';

const T0 = '2026-12-19T12:00:00.000Z';
const T1 = '2026-12-19T12:05:00.000Z';

function makeLog(overrides: Partial<SetLog> & { id: string; setIndex: number }): SetLog {
  return {
    sessionId: 's-1',
    exerciseId: 'supino-reto-barra',
    performedId: 'supino-reto-barra',
    performedName: 'Supino reto com barra',
    weight: 40,
    reps: 8,
    targetWeight: 40,
    targetReps: 8,
    completedAt: T0,
    createdAt: T0,
    updatedAt: T0,
    deletedAt: null,
    ...overrides,
  };
}

function makeSession(overrides: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id: 's-1',
    workoutNumber: 1,
    planWeek: 3,
    kind: 'full',
    status: 'active',
    startedAt: T0,
    completedAt: null,
    sleepHours: null,
    energy: null,
    note: '',
    exercises: [
      {
        exerciseId: 'supino-reto-barra',
        performedId: 'supino-reto-barra',
        performedName: '',
        swapped: false,
        sets: 3,
        low: 6,
        high: 10,
        targetWeight: 40,
        targetReps: 8,
        canonicalSets: 3,
        canonicalLow: 6,
        canonicalHigh: 10,
      },
    ],
    createdAt: T0,
    updatedAt: T0,
    deletedAt: null,
    ...overrides,
  };
}

describe('séries registradas: editar, duplicar e apagar (sets.ts)', () => {
  it('edita carga e repetições mantendo o índice e ignora valores iguais', () => {
    const logs = [
      makeLog({ id: 'a', setIndex: 2, weight: 42.5, reps: 6 }),
      makeLog({ id: 'b', setIndex: 0 }),
      makeLog({ id: 'c', setIndex: 1 }),
    ];
    const change = editLogInSet(logs, 'c', { weight: 47.5, reps: 9 }, T1);
    assert.ok(change);
    assert.deepEqual(
      change.active.map((l) => l.id),
      ['b', 'c', 'a'],
    );
    const edited = change.active[1];
    assert.equal(edited.weight, 47.5);
    assert.equal(edited.reps, 9);
    assert.equal(edited.setIndex, 1);
    assert.equal(edited.updatedAt, T1);
    assert.equal(edited.completedAt, T0);
    assert.deepEqual(change.writes.map((l) => l.id), ['c']);

    const same = editLogInSet(logs, 'c', { weight: 40, reps: 8 }, T1);
    assert.ok(same);
    assert.equal(same.writes.length, 0);
    assert.equal(editLogInSet(logs, 'nao-existe', { weight: 40, reps: 8 }, T1), null);
  });

  it('duplica uma série do meio logo depois da original e reindexa as seguintes', () => {
    const logs = [
      makeLog({ id: 'a', setIndex: 0, weight: 40, reps: 8 }),
      makeLog({ id: 'b', setIndex: 1, weight: 42.5, reps: 7 }),
      makeLog({ id: 'c', setIndex: 2, weight: 45, reps: 6 }),
    ];
    const change = duplicateLogInSet(logs, 'b', 'copy-1', T1);
    assert.ok(change);
    assert.deepEqual(
      change.active.map((l) => [l.id, l.setIndex]),
      [
        ['a', 0],
        ['b', 1],
        ['copy-1', 2],
        ['c', 3],
      ],
    );
    const copy = change.active[2];
    assert.equal(copy.weight, 42.5);
    assert.equal(copy.reps, 7);
    assert.equal(copy.exerciseId, 'supino-reto-barra');
    assert.equal(copy.sessionId, 's-1');
    assert.equal(copy.createdAt, T1);
    assert.equal(copy.completedAt, T1);
    assert.equal(copy.deletedAt, null);

    // Grava a cópia e apenas a série que mudou de índice (a original e a primeira ficam iguais).
    assert.deepEqual(
      change.writes.map((l) => [l.id, l.setIndex]),
      [
        ['copy-1', 2],
        ['c', 3],
      ],
    );
    assert.equal(change.writes[1].updatedAt, T1);
  });

  it('duplica a última série aplicando os valores editados na original e na cópia', () => {
    const logs = [makeLog({ id: 'a', setIndex: 0, weight: 40, reps: 8 })];
    const change = duplicateLogInSet(logs, 'a', 'copy-2', T1, { weight: 45, reps: 9 });
    assert.ok(change);
    assert.equal(change.active.length, 2);
    assert.deepEqual(
      change.active.map((l) => [l.id, l.setIndex, l.weight, l.reps]),
      [
        ['a', 0, 45, 9],
        ['copy-2', 1, 45, 9],
      ],
    );
    assert.deepEqual(change.writes.map((l) => l.id).sort(), ['a', 'copy-2']);
  });

  it('apaga (soft delete) uma série do meio e reindexa as seguintes', () => {
    const logs = [
      makeLog({ id: 'a', setIndex: 0 }),
      makeLog({ id: 'b', setIndex: 1 }),
      makeLog({ id: 'c', setIndex: 2 }),
    ];
    const change = deleteLogFromSet(logs, 'b', T1);
    assert.ok(change);
    assert.deepEqual(
      change.active.map((l) => [l.id, l.setIndex]),
      [
        ['a', 0],
        ['c', 1],
      ],
    );
    assert.equal(change.active[1].updatedAt, T1);

    const removed = change.writes.find((l) => l.id === 'b');
    assert.ok(removed);
    assert.equal(removed.deletedAt, T1);
    assert.equal(removed.updatedAt, T1);
    assert.deepEqual(change.writes.map((l) => l.id).sort(), ['b', 'c']);

    const emptied = deleteLogFromSet(logs, 'a', T1);
    assert.deepEqual(
      emptied?.active.map((l) => l.id),
      ['b', 'c'],
    );
    const single = deleteLogFromSet([makeLog({ id: 'only', setIndex: 0 })], 'only', T1);
    assert.deepEqual(single?.active, []);
    assert.equal(single?.writes[0].deletedAt, T1);
    assert.equal(deleteLogFromSet(logs, 'nao-existe', T1), null);
  });

  it('ignora registros já apagados ao calcular os índices', () => {
    const logs = [
      makeLog({ id: 'a', setIndex: 0 }),
      makeLog({ id: 'old', setIndex: 1, deletedAt: T0 }),
      makeLog({ id: 'c', setIndex: 2 }),
    ];
    const change = duplicateLogInSet(logs, 'a', 'copy', T1);
    assert.deepEqual(
      change?.active.map((l) => [l.id, l.setIndex]),
      [
        ['a', 0],
        ['copy', 1],
        ['c', 2],
      ],
    );
  });

  it('ajusta o total de séries do exercício sem cair abaixo do previsto na fase', () => {
    assert.equal(setsAfterChange(3, 4), 4); // duplicou além do previsto
    assert.equal(setsAfterChange(3, 2), 3); // apagou uma série prevista
    assert.equal(setsAfterChange(3, 0), 3); // apagou todas as registradas
    assert.equal(setsAfterChange(2, 2), 2);
    assert.equal(setsAfterChange(1, 0), 1);

    const previsto = workoutByNumber(1);
    assert.equal(baselineSetsFor({ workoutNumber: 1, planWeek: 1, kind: 'full' }, { exerciseId: 'supino-reto-barra' }), effectiveSets(3, 1));
    assert.equal(baselineSetsFor({ workoutNumber: 1, planWeek: 3, kind: 'full' }, { exerciseId: 'supino-reto-barra' }), 3);
    assert.equal(baselineSetsFor({ workoutNumber: 1, planWeek: 7, kind: 'full' }, { exerciseId: 'supino-reto-barra' }), effectiveSets(3, 7));
    const planBItem = previsto.planB[0];
    assert.equal(
      baselineSetsFor({ workoutNumber: 1, planWeek: 1, kind: 'plan_b' }, { exerciseId: planBItem.exerciseId }),
      effectiveSets(planBItem.sets, 1),
    );
  });

  it('atualiza o total de séries da sessão só quando muda, preservando o resto', () => {
    const session = makeSession();
    const same = withSlotSets(session, 0, 3, T1);
    assert.equal(same, session);

    const updated = withSlotSets(session, 0, 4, T1);
    assert.notEqual(updated, session);
    assert.equal(updated.exercises[0].sets, 4);
    assert.equal(updated.exercises[0].exerciseId, 'supino-reto-barra');
    assert.equal(updated.updatedAt, T1);
    assert.equal(updated.exercises.length, 1);
    assert.equal(withSlotSets(session, 9, 4, T1), session);
  });
});
