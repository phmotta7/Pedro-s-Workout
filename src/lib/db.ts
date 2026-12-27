import Dexie, { type Table } from 'dexie';
import type {
  EntityName,
  LocalProfile,
  Measurement,
  MetaEntry,
  OutboxEntry,
  PhotoRecord,
  PlanClosure,
  SetLog,
  WorkoutSession,
} from './types';

class PedroWorkoutDB extends Dexie {
  profiles!: Table<LocalProfile, string>;
  sessions!: Table<WorkoutSession, string>;
  setLogs!: Table<SetLog, string>;
  measurements!: Table<Measurement, string>;
  photos!: Table<PhotoRecord, string>;
  closures!: Table<PlanClosure, string>;
  outbox!: Table<OutboxEntry, string>;
  meta!: Table<MetaEntry, string>;

  constructor() {
    super('pedro-workout');
    this.version(1).stores({
      profiles: 'userId',
      sessions: 'id, status, workoutNumber, planWeek, completedAt, updatedAt',
      setLogs: 'id, sessionId, exerciseId, updatedAt',
      measurements: 'id, week, updatedAt',
      photos: 'exerciseId, updatedAt',
      outbox: 'id, entity, rowId, queuedAt',
      meta: 'key',
    });
    this.version(2).stores({
      profiles: 'userId',
      sessions: 'id, status, workoutNumber, planWeek, completedAt, updatedAt',
      setLogs: 'id, sessionId, exerciseId, updatedAt',
      measurements: 'id, week, updatedAt',
      photos: 'exerciseId, updatedAt',
      closures: 'id, cycle, planWeek, updatedAt',
      outbox: 'id, entity, rowId, queuedAt',
      meta: 'key',
    });
  }
}

export const db = new PedroWorkoutDB();

export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback raro (navegadores antigos sem crypto.randomUUID)
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function nowIso(): string {
  return new Date().toISOString();
}

function outboxId(entity: EntityName, rowId: string): string {
  return `${entity}:${rowId}`;
}

function outboxRow(entity: EntityName, rowId: string, queuedAt: string): OutboxEntry {
  return { id: outboxId(entity, rowId), entity, rowId, queuedAt };
}

// A gravação local e a entrada na fila de sincronização acontecem na MESMA transação:
// se o app for fechado no meio, ou as duas valem ou nenhuma vale — nunca fica um dado
// alterado no aparelho sem nunca ter sido enviado para a nuvem.
export async function putProfileLocal(profile: LocalProfile, queue = true): Promise<void> {
  if (!queue) {
    await db.profiles.put(profile);
    return;
  }
  await db.transaction('rw', [db.profiles, db.outbox], async () => {
    await db.profiles.put(profile);
    await db.outbox.put(outboxRow('profile', profile.userId, profile.updatedAt));
  });
}

export async function putSessionLocal(session: WorkoutSession, queue = true): Promise<void> {
  if (!queue) {
    await db.sessions.put(session);
    return;
  }
  await db.transaction('rw', [db.sessions, db.outbox], async () => {
    await db.sessions.put(session);
    await db.outbox.put(outboxRow('sessions', session.id, session.updatedAt));
  });
}

export async function putSetLogLocal(log: SetLog, queue = true): Promise<void> {
  if (!queue) {
    await db.setLogs.put(log);
    return;
  }
  await db.transaction('rw', [db.setLogs, db.outbox], async () => {
    await db.setLogs.put(log);
    await db.outbox.put(outboxRow('setLogs', log.id, log.updatedAt));
  });
}

/** Grava várias séries (e, se preciso, a sessão) na mesma transação com a fila de sincronização. */
export async function putSetLogsLocal(logs: SetLog[], session?: WorkoutSession): Promise<void> {
  await db.transaction('rw', [db.setLogs, db.sessions, db.outbox], async () => {
    for (const log of logs) {
      await db.setLogs.put(log);
      await db.outbox.put(outboxRow('setLogs', log.id, log.updatedAt));
    }
    if (session) {
      await db.sessions.put(session);
      await db.outbox.put(outboxRow('sessions', session.id, session.updatedAt));
    }
  });
}

export async function putMeasurementLocal(measurement: Measurement, queue = true): Promise<void> {
  if (!queue) {
    await db.measurements.put(measurement);
    return;
  }
  await db.transaction('rw', [db.measurements, db.outbox], async () => {
    await db.measurements.put(measurement);
    await db.outbox.put(outboxRow('measurements', measurement.id, measurement.updatedAt));
  });
}

export async function putClosureLocal(closure: PlanClosure, queue = true): Promise<void> {
  if (!queue) {
    await db.closures.put(closure);
    return;
  }
  await db.transaction('rw', [db.closures, db.outbox], async () => {
    await db.closures.put(closure);
    await db.outbox.put(outboxRow('closures', closure.id, closure.updatedAt));
  });
}

export async function putPhotoLocal(photo: PhotoRecord, queue = true): Promise<void> {
  if (!queue) {
    await db.photos.put(photo);
    return;
  }
  await db.transaction('rw', [db.photos, db.outbox], async () => {
    await db.photos.put(photo);
    await db.outbox.put(outboxRow('photos', photo.exerciseId, photo.updatedAt));
  });
}

export async function getMeta(key: string): Promise<string | null> {
  const entry = await db.meta.get(key);
  return entry?.value ?? null;
}

export async function setMeta(key: string, value: string): Promise<void> {
  await db.meta.put({ key, value });
}

export async function removeOutboxIfUnchanged(entry: OutboxEntry): Promise<void> {
  await db.transaction('rw', db.outbox, async () => {
    const current = await db.outbox.get(entry.id);
    if (current && current.queuedAt === entry.queuedAt) {
      await db.outbox.delete(entry.id);
    }
  });
}

export async function pendingOutboxCount(): Promise<number> {
  return db.outbox.count();
}

/** Apaga todos os dados locais (usado ao sair da conta ou trocar de usuário). */
export async function wipeLocalData(): Promise<void> {
  await db.transaction(
    'rw',
    [db.profiles, db.sessions, db.setLogs, db.measurements, db.photos, db.closures, db.outbox, db.meta],
    async () => {
      await Promise.all([
        db.profiles.clear(),
        db.sessions.clear(),
        db.setLogs.clear(),
        db.measurements.clear(),
        db.photos.clear(),
        db.closures.clear(),
        db.outbox.clear(),
        db.meta.clear(),
      ]);
    },
  );
}
