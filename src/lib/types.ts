export type WorkoutKind = 'full' | 'plan_b';
export type SessionStatus = 'active' | 'completed' | 'discarded';

export interface SessionExercise {
  /** Lugar no plano (define a progressão). */
  exerciseId: string;
  /** Exercício que será realmente executado (original ou substituto). */
  performedId: string;
  performedName: string;
  swapped: boolean;
  /** Séries efetivas nesta sessão (ajustadas pela fase da semana). */
  sets: number;
  /** Faixa de repetições do item desta sessão. */
  low: number;
  high: number;
  /** Alvo calculado para esta sessão. null = primeira vez, sem histórico. */
  targetWeight: number | null;
  targetReps: number;
  /** Série/faixa do exercício no treino completo (regra da planilha). */
  canonicalSets: number;
  canonicalLow: number;
  canonicalHigh: number;
}

export interface WorkoutSession {
  id: string;
  workoutNumber: number;
  planWeek: number;
  kind: WorkoutKind;
  status: SessionStatus;
  startedAt: string;
  completedAt: string | null;
  sleepHours: number | null;
  energy: number | null;
  note: string;
  exercises: SessionExercise[];
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface SetLog {
  id: string;
  sessionId: string;
  /** Lugar no plano (progressão). */
  exerciseId: string;
  performedId: string;
  performedName: string;
  setIndex: number;
  weight: number;
  reps: number;
  targetWeight: number | null;
  targetReps: number;
  completedAt: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Measurement {
  id: string;
  week: number;
  date: string;
  weightKg: number | null;
  waistCm: number | null;
  note: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

/** Encerramento antecipado de uma semana do plano (ex.: feriado fechou a academia). */
export interface PlanClosure {
  id: string;
  /** Ciclo/semana do plano em que a semana foi encerrada (1 = primeira semana). */
  cycle: number;
  /** Semana do plano (1..12; fica em 12 depois de concluído o plano). */
  planWeek: number;
  /** Treinos que deixaram de ser feitos nessa semana (1..5). */
  skipped: number;
  closedAt: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface LocalProfile {
  userId: string;
  email: string;
  displayName: string;
  heightCm: number;
  startWeightKg: number;
  targetWeightKg: number;
  createdAt: string;
  updatedAt: string;
}

export interface PhotoRecord {
  exerciseId: string;
  blob: Blob | null;
  mime: string;
  updatedAt: string;
  storagePath: string;
  deletedAt: string | null;
}

export type EntityName = 'profile' | 'sessions' | 'setLogs' | 'measurements' | 'photos' | 'closures';

export interface OutboxEntry {
  id: string;
  entity: EntityName;
  rowId: string;
  queuedAt: string;
}

export interface MetaEntry {
  key: string;
  value: string;
}
