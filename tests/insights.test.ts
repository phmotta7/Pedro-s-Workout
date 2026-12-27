import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { WORKOUTS, effectiveSets } from '../src/lib/catalog';
import { consistencyCalendar } from '../src/lib/consistency';
import {
  EXERCISE_MUSCLE_CREDIT,
  MUSCLE_GROUPS,
  currentCycleSessions,
  muscleBalance,
  type MuscleId,
} from '../src/lib/muscles';
import type { PlanClosure, SetLog, WorkoutSession } from '../src/lib/types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function localIso(year: number, monthIndex: number, day: number, hour = 10): string {
  return new Date(year, monthIndex, day, hour, 0, 0).toISOString();
}

function makeSession(overrides: Partial<WorkoutSession> & { id: string }): WorkoutSession {
  return {
    workoutNumber: 1,
    planWeek: 1,
    kind: 'full',
    status: 'completed',
    startedAt: localIso(2026, 11, 19, 9),
    completedAt: localIso(2026, 11, 19, 10),
    sleepHours: null,
    energy: null,
    note: '',
    exercises: [],
    createdAt: localIso(2026, 11, 19, 9),
    updatedAt: localIso(2026, 11, 19, 10),
    deletedAt: null,
    ...overrides,
  };
}

function makeLog(
  overrides: Partial<SetLog> & {
    id: string;
    sessionId: string;
    exerciseId: string;
    performedId: string;
    weight: number;
    reps: number;
  },
): SetLog {
  const when = localIso(2026, 11, 19, 10);
  return {
    performedName: 'Exercício',
    setIndex: 0,
    targetWeight: null,
    targetReps: 0,
    completedAt: when,
    createdAt: when,
    updatedAt: when,
    deletedAt: null,
    ...overrides,
  };
}

function findDay(calendar: ReturnType<typeof consistencyCalendar>, iso: string) {
  return calendar.weeks.flatMap((w) => w.days).find((d) => d?.iso === iso) ?? null;
}

function plannedEquivalent(muscleId: MuscleId, week: number): number {
  let sum = 0;
  for (const workout of WORKOUTS) {
    for (const item of workout.items) {
      const share = EXERCISE_MUSCLE_CREDIT[item.exerciseId][muscleId] ?? 0;
      sum += effectiveSets(item.sets, week) * share;
    }
  }
  return Math.round(sum * 10) / 10;
}

// ---------------------------------------------------------------------------
// Calendário de constância
// ---------------------------------------------------------------------------

describe('calendário de constância (consistency.ts)', () => {
  const today = new Date(2026, 11, 19, 12); // sábado, 19/12/2026

  it('sem treinos: 53 colunas de segunda a domingo, terminando na semana atual', () => {
    const cal = consistencyCalendar([], today);
    assert.equal(cal.weeks.length, 53);
    assert.equal(cal.weeks[0].days[0]?.iso, '2025-12-15'); // segunda-feira, 52 semanas antes
    assert.equal(cal.weeks[52].days[0]?.iso, '2026-12-14');
    assert.equal(cal.weeks[52].days[5]?.iso, '2026-12-19');
    assert.equal(cal.weeks[52].days[5]?.isToday, true);
    assert.equal(cal.weeks[52].days[6], null); // domingo ainda não chegou
    assert.equal(cal.total, 0);
    assert.equal(cal.activeDays, 0);
    assert.equal(cal.yearTotal, 0);
    assert.equal(cal.bestWeek, 0);
    assert.equal(cal.year, 2026);

    // 53 semanas x 7 dias, menos o domingo futuro.
    const presentDays = cal.weeks.flatMap((w) => w.days).filter((d) => d != null).length;
    assert.equal(presentDays, 53 * 7 - 1);
    for (const week of cal.weeks) {
      assert.equal(week.days.length, 7);
    }

    // Rótulos de mês: começa em dez/2025 e termina em dez/2026.
    assert.deepEqual(cal.months[0], { weekIndex: 0, label: 'dez' });
    assert.deepEqual(cal.months[cal.months.length - 1], { weekIndex: 51, label: 'dez' });
    assert.ok(cal.months.length >= 12);
    for (let i = 1; i < cal.months.length; i++) {
      assert.ok(cal.months[i].weekIndex > cal.months[i - 1].weekIndex);
    }
  });

  it('conta treinos por dia, níveis, ano civil, melhor semana e ignora sessões inválidas', () => {
    const d = (day: number, monthIndex = 11, year = 2026, hour = 10) => localIso(year, monthIndex, day, hour);
    const sessions: WorkoutSession[] = [
      // Hoje (19/12): 1 treino → nível 1
      makeSession({ id: 'hoje', completedAt: d(19), updatedAt: d(19) }),
      // Quinta (17/12): 2 treinos no mesmo dia → nível 2
      makeSession({ id: 'qui-1', completedAt: d(17, 11, 2026, 9), updatedAt: d(17, 11, 2026, 9) }),
      makeSession({ id: 'qui-2', completedAt: d(17, 11, 2026, 18), updatedAt: d(17, 11, 2026, 18) }),
      // Segunda (14/12): 3 treinos → nível 3 (saturado) e melhor semana = 6
      makeSession({ id: 'seg-1', completedAt: d(14, 11, 2026, 8), updatedAt: d(14, 11, 2026, 8) }),
      makeSession({ id: 'seg-2', completedAt: d(14, 11, 2026, 12), updatedAt: d(14, 11, 2026, 12) }),
      makeSession({ id: 'seg-3', completedAt: d(14, 11, 2026, 19), updatedAt: d(14, 11, 2026, 19) }),
      // Sábado anterior (12/12): 1 treino na semana anterior
      makeSession({ id: 'sab', completedAt: d(12), updatedAt: d(12) }),
      // Primeiro dia do período (15/12/2025, segunda): conta no total, mas não no ano de 2026
      makeSession({ id: 'inicio', completedAt: d(15, 11, 2025), updatedAt: d(15, 11, 2025) }),
      // Fora do período (domingo 14/12/2025): não conta
      makeSession({ id: 'fora', completedAt: d(14, 11, 2025), updatedAt: d(14, 11, 2025) }),
      // Não devem contar
      makeSession({ id: 'ativa', status: 'active', completedAt: null, updatedAt: d(18) }),
      makeSession({ id: 'descartada', status: 'discarded', completedAt: d(18), updatedAt: d(18) }),
      makeSession({ id: 'apagada', completedAt: d(18), updatedAt: d(18), deletedAt: d(18, 11, 2026, 11) }),
      makeSession({ id: 'invalida', completedAt: 'não é data', updatedAt: 'não é data' }),
    ];

    const cal = consistencyCalendar(sessions, today);
    assert.equal(cal.total, 8);
    assert.equal(cal.activeDays, 5);
    assert.equal(cal.yearTotal, 7);
    assert.equal(cal.bestWeek, 6); // semana de 14/12 a 20/12: 3 + 2 + 1

    assert.equal(findDay(cal, '2026-12-19')?.level, 1);
    assert.equal(findDay(cal, '2026-12-19')?.isToday, true);
    assert.equal(findDay(cal, '2026-12-17')?.level, 2);
    assert.equal(findDay(cal, '2026-12-14')?.level, 3);
    assert.equal(findDay(cal, '2026-12-14')?.isToday, false);
    assert.equal(findDay(cal, '2026-12-12')?.level, 1);
    assert.equal(findDay(cal, '2025-12-15')?.level, 1);
    assert.equal(findDay(cal, '2025-12-14'), null);
    assert.equal(findDay(cal, '2026-12-18')?.level, 0);
  });
});

// ---------------------------------------------------------------------------
// Mapa muscular
// ---------------------------------------------------------------------------

describe('mapa muscular (muscles.ts)', () => {
  it('tem crédito para os 28 exercícios do catálogo e 11 grupos na ordem', () => {
    const ids = new Set<string>();
    for (const workout of WORKOUTS) {
      for (const item of [...workout.items, ...workout.planB]) ids.add(item.exerciseId);
    }
    assert.equal(ids.size, 28);
    for (const id of ids) assert.ok(id in EXERCISE_MUSCLE_CREDIT, `sem crédito: ${id}`);
    assert.equal(Object.keys(EXERCISE_MUSCLE_CREDIT).length, 28);
    assert.deepEqual(
      MUSCLE_GROUPS.map((g) => g.id),
      ['peito', 'ombros', 'biceps', 'triceps', 'abdomen', 'costas', 'lombar', 'gluteos', 'quadriceps', 'posterior', 'panturrilha'],
    );
  });

  it('séries planejadas por grupo seguem a fase da semana', () => {
    const week3 = muscleBalance([], [], 3);
    assert.deepEqual(
      week3.map((r) => [r.id, r.setsPlanned]),
      [
        ['peito', 10],
        ['ombros', 16],
        ['biceps', 12],
        ['triceps', 11],
        ['abdomen', 6],
        ['costas', 14.5],
        ['lombar', 4],
        ['gluteos', 7],
        ['quadriceps', 11],
        ['posterior', 12.5],
        ['panturrilha', 6],
      ],
    );
    for (const row of week3) {
      assert.equal(row.setsDone, 0);
      assert.equal(row.volumeKg, 0);
      assert.equal(row.ratio, 0);
    }

    const week7 = muscleBalance([], [], 7);
    assert.deepEqual(
      week7.map((r) => [r.id, r.setsPlanned]),
      [
        ['peito', 6],
        ['ombros', 9.5],
        ['biceps', 6.5],
        ['triceps', 6],
        ['abdomen', 4],
        ['costas', 8.5],
        ['lombar', 2.5],
        ['gluteos', 4],
        ['quadriceps', 6],
        ['posterior', 7.5],
        ['panturrilha', 4],
      ],
    );
  });

  it('ciclo atual usa só os treinos concluídos desde o último múltiplo de 5', () => {
    const completed = Array.from({ length: 7 }, (_, i) =>
      makeSession({
        id: `c-${i + 1}`,
        completedAt: localIso(2026, 11, 1 + i, 10),
        updatedAt: localIso(2026, 11, 1 + i, 10),
      }),
    );
    const cycle = currentCycleSessions(completed);
    assert.deepEqual(
      cycle.map((s) => s.id),
      ['c-7', 'c-6'],
    );
    // Ativo, descartado e apagado não entram.
    const withJunk = [
      ...completed,
      makeSession({ id: 'ativo', status: 'active', completedAt: null }),
      makeSession({ id: 'descartado', status: 'discarded' }),
      makeSession({ id: 'apagado', deletedAt: localIso(2026, 11, 18) }),
    ];
    assert.deepEqual(
      currentCycleSessions(withJunk).map((s) => s.id),
      ['c-7', 'c-6'],
    );
  });

  it('ciclo atual reinicia quando a semana é encerrada antes dos 5 treinos', () => {
    const week1 = [1, 2, 3].map((n) =>
      makeSession({
        id: `w1-${n}`,
        workoutNumber: n,
        planWeek: 1,
        completedAt: localIso(2026, 11, n, 10),
        updatedAt: localIso(2026, 11, n, 10),
      }),
    );
    const closure: PlanClosure = {
      id: 'close-w1',
      cycle: 1,
      planWeek: 1,
      skipped: 2,
      closedAt: localIso(2026, 11, 4, 10),
      createdAt: localIso(2026, 11, 4, 10),
      updatedAt: localIso(2026, 11, 4, 10),
      deletedAt: null,
    };

    // Semana 1 encerrada: o ciclo atual começa vazio na semana 2.
    assert.deepEqual(currentCycleSessions(week1, [closure]), []);

    const firstOfWeek2 = makeSession({
      id: 'w2-1',
      workoutNumber: 1,
      planWeek: 2,
      completedAt: localIso(2026, 11, 5, 10),
      updatedAt: localIso(2026, 11, 5, 10),
    });
    assert.deepEqual(
      currentCycleSessions([...week1, firstOfWeek2], [closure]).map((s) => s.id),
      ['w2-1'],
    );
  });

  it('atribui séries e volume ao exercício realmente executado no ciclo atual', () => {
    // 5 treinos concluídos fecham a semana 1; o 6º abre a semana 2 com 1 treino feito no ciclo.
    const base = Array.from({ length: 5 }, (_, i) =>
      makeSession({
        id: `old-${i + 1}`,
        workoutNumber: i + 1,
        completedAt: localIso(2026, 10, 1 + i, 10),
        updatedAt: localIso(2026, 10, 1 + i, 10),
      }),
    );
    const current = makeSession({
      id: 'cur',
      workoutNumber: 1,
      planWeek: 2,
      completedAt: localIso(2026, 11, 10),
      updatedAt: localIso(2026, 11, 10),
    });
    const active = makeSession({
      id: 'ativo',
      status: 'active',
      completedAt: null,
      updatedAt: localIso(2026, 11, 12),
    });
    const sessions = [...base, current, active];

    const logs: SetLog[] = [
      // Lugar do supino reto, mas a máquina estava ocupada: feito no supino reto na máquina (60 kg × 10).
      makeLog({ id: 'l1', sessionId: 'cur', exerciseId: 'supino-reto-barra', performedId: 'supino-reto-maquina', weight: 60, reps: 10 }),
      // Trocado para crucifixo na máquina (20 kg × 12).
      makeLog({ id: 'l2', sessionId: 'cur', exerciseId: 'supino-reto-barra', performedId: 'crucifixo-maquina', weight: 20, reps: 12, setIndex: 1 }),
      // Série apagada não conta.
      makeLog({ id: 'l3', sessionId: 'cur', exerciseId: 'supino-reto-barra', performedId: 'supino-reto-barra', weight: 100, reps: 10, setIndex: 2, deletedAt: localIso(2026, 11, 10, 11) }),
      // Série de treino antigo (fora do ciclo atual) não conta.
      makeLog({ id: 'l4', sessionId: 'old-1', exerciseId: 'supino-reto-barra', performedId: 'supino-reto-barra', weight: 100, reps: 5 }),
      // Série de treino ainda ativo não conta.
      makeLog({ id: 'l5', sessionId: 'ativo', exerciseId: 'supino-reto-barra', performedId: 'supino-reto-barra', weight: 80, reps: 8 }),
    ];

    const rows = muscleBalance(sessions, logs, 2);
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));

    assert.equal(byId.peito.setsDone, 2);
    assert.equal(byId.peito.volumeKg, 840); // 60*10 + 20*12
    assert.equal(byId.peito.setsPlanned, plannedEquivalent('peito', 2));
    assert.equal(byId.peito.ratio, 2 / plannedEquivalent('peito', 2));

    assert.equal(byId.ombros.setsDone, 0.5);
    assert.equal(byId.ombros.volumeKg, 300); // metade de 60*10
    assert.equal(byId.triceps.setsDone, 0.5);
    assert.equal(byId.triceps.volumeKg, 300);

    // Nenhum outro grupo recebeu volume.
    const others = rows.filter((r) => !['peito', 'ombros', 'triceps'].includes(r.id));
    for (const row of others) {
      assert.equal(row.setsDone, 0);
      assert.equal(row.volumeKg, 0);
    }
  });
});
