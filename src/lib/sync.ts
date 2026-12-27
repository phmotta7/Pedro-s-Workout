import {
  db,
  getMeta,
  newId,
  nowIso,
  putPhotoLocal,
  putProfileLocal,
  removeOutboxIfUnchanged,
  setMeta,
  wipeLocalData,
} from './db';
import { PHOTO_BUCKET, supabase } from './supabase';
import type {
  EntityName,
  LocalProfile,
  Measurement,
  OutboxEntry,
  PhotoRecord,
  PlanClosure,
  SetLog,
  WorkoutSession,
} from './types';

const ENTITY_ORDER: Record<EntityName, number> = {
  profile: 0,
  sessions: 1,
  setLogs: 2,
  measurements: 3,
  photos: 4,
  closures: 5,
};

const TABLE = {
  profiles: 'profiles',
  sessions: 'workout_sessions',
  setLogs: 'set_logs',
  measurements: 'measurements',
  photos: 'exercise_photos',
  closures: 'plan_closures',
} as const;

function errorMessage(error: unknown): string {
  if (!error) return 'Erro desconhecido';
  if (typeof error === 'string') return error;
  const e = error as { message?: string; details?: string; hint?: string; code?: string };
  return [e.message, e.details, e.code].filter(Boolean).join(' · ') || 'Erro desconhecido';
}

function assertOk<T extends { error: unknown }>(result: T, context: string): T {
  if (result.error) throw new Error(`${context}: ${errorMessage(result.error)}`);
  return result;
}

/**
 * "A nuvem é mais nova que o aparelho?" — último a escrever vence.
 * Compara pelo instante real (Date.parse), não pelo texto: a nuvem devolve "+00:00"
 * com quantidade variável de casas decimais, o que quebraria uma comparação de strings.
 */
function isNewer(remoteIso: string | null | undefined, localIso: string | null | undefined): boolean {
  if (!remoteIso) return false;
  if (!localIso) return true;
  const remote = Date.parse(remoteIso);
  const local = Date.parse(localIso);
  if (Number.isFinite(remote) && Number.isFinite(local)) return remote > local;
  return remoteIso > localIso;
}

// ---------------------------------------------------------------------------
// Mapeamentos local (camelCase) <-> nuvem (snake_case)
// ---------------------------------------------------------------------------

function profileToRemote(p: LocalProfile) {
  return {
    user_id: p.userId,
    email: p.email,
    display_name: p.displayName,
    height_cm: p.heightCm,
    start_weight_kg: p.startWeightKg,
    target_weight_kg: p.targetWeightKg,
    created_at: p.createdAt,
    updated_at: p.updatedAt,
  };
}

function profileFromRemote(r: Record<string, unknown>): LocalProfile {
  const rawHeight = Number(r.height_cm ?? 175);
  return {
    userId: r.user_id as string,
    email: (r.email as string) ?? '',
    displayName: (r.display_name as string) ?? 'Pedro',
    // Altura sempre em centímetros (ex.: 175). Versões antigas gravavam em metros (1.75).
    heightCm: Number.isFinite(rawHeight) && rawHeight > 0 && rawHeight < 3 ? Math.round(rawHeight * 100) : rawHeight,
    startWeightKg: Number(r.start_weight_kg ?? 78),
    targetWeightKg: Number(r.target_weight_kg ?? 72),
    createdAt: (r.created_at as string) ?? nowIso(),
    updatedAt: (r.updated_at as string) ?? nowIso(),
  };
}

function sessionToRemote(s: WorkoutSession, userId: string) {
  return {
    id: s.id,
    user_id: userId,
    workout_number: s.workoutNumber,
    plan_week: s.planWeek,
    kind: s.kind,
    status: s.status,
    started_at: s.startedAt,
    completed_at: s.completedAt,
    sleep_hours: s.sleepHours,
    energy: s.energy,
    note: s.note,
    exercises: s.exercises,
    created_at: s.createdAt,
    updated_at: s.updatedAt,
    deleted_at: s.deletedAt,
  };
}

function sessionFromRemote(r: Record<string, unknown>): WorkoutSession {
  return {
    id: r.id as string,
    workoutNumber: Number(r.workout_number),
    planWeek: Number(r.plan_week),
    kind: r.kind === 'plan_b' ? 'plan_b' : 'full',
    status: r.status === 'discarded' ? 'discarded' : r.status === 'completed' ? 'completed' : 'active',
    startedAt: (r.started_at as string) ?? nowIso(),
    completedAt: (r.completed_at as string | null) ?? null,
    sleepHours: r.sleep_hours == null ? null : Number(r.sleep_hours),
    energy: r.energy == null ? null : Number(r.energy),
    note: (r.note as string) ?? '',
    exercises: Array.isArray(r.exercises) ? (r.exercises as WorkoutSession['exercises']) : [],
    createdAt: (r.created_at as string) ?? nowIso(),
    updatedAt: (r.updated_at as string) ?? nowIso(),
    deletedAt: (r.deleted_at as string | null) ?? null,
  };
}

function setLogToRemote(l: SetLog, userId: string) {
  return {
    id: l.id,
    user_id: userId,
    session_id: l.sessionId,
    exercise_id: l.exerciseId,
    performed_id: l.performedId,
    performed_name: l.performedName,
    set_index: l.setIndex,
    weight: l.weight,
    reps: l.reps,
    target_weight: l.targetWeight,
    target_reps: l.targetReps,
    completed_at: l.completedAt,
    created_at: l.createdAt,
    updated_at: l.updatedAt,
    deleted_at: l.deletedAt,
  };
}

function setLogFromRemote(r: Record<string, unknown>): SetLog {
  return {
    id: r.id as string,
    sessionId: r.session_id as string,
    exerciseId: r.exercise_id as string,
    performedId: (r.performed_id as string) ?? (r.exercise_id as string),
    performedName: (r.performed_name as string) ?? '',
    setIndex: Number(r.set_index ?? 0),
    weight: Number(r.weight ?? 0),
    reps: Number(r.reps ?? 0),
    targetWeight: r.target_weight == null ? null : Number(r.target_weight),
    targetReps: Number(r.target_reps ?? 0),
    completedAt: (r.completed_at as string) ?? nowIso(),
    createdAt: (r.created_at as string) ?? nowIso(),
    updatedAt: (r.updated_at as string) ?? nowIso(),
    deletedAt: (r.deleted_at as string | null) ?? null,
  };
}

function closureToRemote(c: PlanClosure, userId: string) {
  return {
    id: c.id,
    user_id: userId,
    cycle: c.cycle,
    plan_week: c.planWeek,
    skipped: c.skipped,
    closed_at: c.closedAt,
    created_at: c.createdAt,
    updated_at: c.updatedAt,
    deleted_at: c.deletedAt,
  };
}

function closureFromRemote(r: Record<string, unknown>): PlanClosure {
  return {
    id: r.id as string,
    cycle: Number(r.cycle ?? 1),
    planWeek: Number(r.plan_week ?? 1),
    skipped: Number(r.skipped ?? 0),
    closedAt: (r.closed_at as string) ?? nowIso(),
    createdAt: (r.created_at as string) ?? nowIso(),
    updatedAt: (r.updated_at as string) ?? nowIso(),
    deletedAt: (r.deleted_at as string | null) ?? null,
  };
}

function measurementToRemote(m: Measurement, userId: string) {
  return {
    id: m.id,
    user_id: userId,
    week: m.week,
    measured_on: m.date,
    weight_kg: m.weightKg,
    waist_cm: m.waistCm,
    note: m.note,
    created_at: m.createdAt,
    updated_at: m.updatedAt,
    deleted_at: m.deletedAt,
  };
}

function measurementFromRemote(r: Record<string, unknown>): Measurement {
  return {
    id: r.id as string,
    week: Number(r.week),
    date: (r.measured_on as string) ?? nowIso().slice(0, 10),
    weightKg: r.weight_kg == null ? null : Number(r.weight_kg),
    waistCm: r.waist_cm == null ? null : Number(r.waist_cm),
    note: (r.note as string) ?? '',
    createdAt: (r.created_at as string) ?? nowIso(),
    updatedAt: (r.updated_at as string) ?? nowIso(),
    deletedAt: (r.deleted_at as string | null) ?? null,
  };
}

// ---------------------------------------------------------------------------
// Push (outbox)
// ---------------------------------------------------------------------------

function extensionFor(mime: string): string {
  if (mime.includes('png')) return 'png';
  if (mime.includes('webp')) return 'webp';
  return 'jpg';
}

async function pushEntry(userId: string, entry: OutboxEntry): Promise<void> {
  const { entity, rowId } = entry;

  if (entity === 'profile') {
    const local = await db.profiles.get(rowId);
    if (!local) return;
    assertOk(
      await supabase.from(TABLE.profiles).upsert(profileToRemote(local), { onConflict: 'user_id' }),
      'Perfil',
    );
    return;
  }

  if (entity === 'sessions') {
    const local = await db.sessions.get(rowId);
    if (!local) return;
    assertOk(
      await supabase.from(TABLE.sessions).upsert(sessionToRemote(local, userId), { onConflict: 'id' }),
      'Treino',
    );
    return;
  }

  if (entity === 'setLogs') {
    const local = await db.setLogs.get(rowId);
    if (!local) return;
    assertOk(
      await supabase.from(TABLE.setLogs).upsert(setLogToRemote(local, userId), { onConflict: 'id' }),
      'Série',
    );
    return;
  }

  if (entity === 'closures') {
    const local = await db.closures.get(rowId);
    if (!local) return;
    const result = await supabase.from(TABLE.closures).upsert(closureToRemote(local, userId), { onConflict: 'id' });
    if (result.error) {
      const message = errorMessage(result.error);
      const missingTable = /plan_closures|schema cache|does not exist|Could not find the table/i.test(message);
      throw new Error(
        missingTable
          ? 'Encerramento de semana: rode a migração supabase/migrations/20261227000001_plan_closures.sql no Supabase.'
          : `Encerramento de semana: ${message}`,
      );
    }
    return;
  }

  if (entity === 'measurements') {
    const local = await db.measurements.get(rowId);
    if (!local) return;
    assertOk(
      await supabase.from(TABLE.measurements).upsert(measurementToRemote(local, userId), { onConflict: 'id' }),
      'Medida',
    );
    return;
  }

  if (entity === 'photos') {
    const local = await db.photos.get(rowId);
    if (!local) return;
    const oldPath = local.storagePath || '';

    if (local.deletedAt || !local.blob) {
      if (oldPath) {
        await supabase.storage.from(PHOTO_BUCKET).remove([oldPath]).catch(() => undefined);
      }
      assertOk(
        await supabase.from(TABLE.photos).upsert(
          {
            user_id: userId,
            exercise_id: rowId,
            storage_path: '',
            updated_at: local.updatedAt,
            deleted_at: local.deletedAt ?? nowIso(),
          },
          { onConflict: 'user_id,exercise_id' },
        ),
        'Foto',
      );
      return;
    }

    const path = `${userId}/${rowId}-${Date.now()}.${extensionFor(local.mime)}`;
    const upload = await supabase.storage.from(PHOTO_BUCKET).upload(path, local.blob, {
      contentType: local.mime || 'image/jpeg',
      upsert: false,
      cacheControl: '31536000',
    });
    if (upload.error) throw new Error(`Upload da foto: ${errorMessage(upload.error)}`);

    assertOk(
      await supabase.from(TABLE.photos).upsert(
        {
          user_id: userId,
          exercise_id: rowId,
          storage_path: path,
          updated_at: local.updatedAt,
          deleted_at: null,
        },
        { onConflict: 'user_id,exercise_id' },
      ),
      'Foto',
    );

    await db.photos.update(rowId, { storagePath: path });
    if (oldPath && oldPath !== path) {
      await supabase.storage.from(PHOTO_BUCKET).remove([oldPath]).catch(() => undefined);
    }
  }
}

// ---------------------------------------------------------------------------
// Pull
// ---------------------------------------------------------------------------

async function pullRemote(userId: string): Promise<number> {
  let changed = 0;

  // Perfil
  {
    const { data, error } = await supabase.from(TABLE.profiles).select('*').eq('user_id', userId).maybeSingle();
    if (error) throw new Error(`Perfil: ${errorMessage(error)}`);
    if (data) {
      const remote = profileFromRemote(data as Record<string, unknown>);
      const local = await db.profiles.get(userId);
      if (!local || isNewer(remote.updatedAt, local.updatedAt)) {
        await putProfileLocal(remote, false);
        changed++;
      }
    }
  }

  // Sessões
  {
    const { data, error } = await supabase.from(TABLE.sessions).select('*').eq('user_id', userId);
    if (error) throw new Error(`Treinos: ${errorMessage(error)}`);
    for (const raw of (data ?? []) as Record<string, unknown>[]) {
      const remote = sessionFromRemote(raw);
      const local = await db.sessions.get(remote.id);
      if (!local || isNewer(remote.updatedAt, local.updatedAt)) {
        await db.sessions.put(remote);
        changed++;
      }
    }
  }

  // Séries
  {
    const { data, error } = await supabase.from(TABLE.setLogs).select('*').eq('user_id', userId);
    if (error) throw new Error(`Séries: ${errorMessage(error)}`);
    for (const raw of (data ?? []) as Record<string, unknown>[]) {
      const remote = setLogFromRemote(raw);
      const local = await db.setLogs.get(remote.id);
      if (!local || isNewer(remote.updatedAt, local.updatedAt)) {
        await db.setLogs.put(remote);
        changed++;
      }
    }
  }

  // Medidas
  {
    const { data, error } = await supabase.from(TABLE.measurements).select('*').eq('user_id', userId);
    if (error) throw new Error(`Medidas: ${errorMessage(error)}`);
    for (const raw of (data ?? []) as Record<string, unknown>[]) {
      const remote = measurementFromRemote(raw);
      const local = await db.measurements.get(remote.id);
      if (!local || isNewer(remote.updatedAt, local.updatedAt)) {
        await db.measurements.put(remote);
        changed++;
      }
    }
  }

  // Encerramentos antecipados de semana
  {
    const { data, error } = await supabase.from(TABLE.closures).select('*').eq('user_id', userId);
    if (error) throw new Error(`Encerramentos de semana: ${errorMessage(error)}`);
    for (const raw of (data ?? []) as Record<string, unknown>[]) {
      const remote = closureFromRemote(raw);
      const local = await db.closures.get(remote.id);
      if (!local || isNewer(remote.updatedAt, local.updatedAt)) {
        await db.closures.put(remote);
        changed++;
      }
    }
  }

  // Fotos (metadados + arquivo)
  {
    const { data, error } = await supabase
      .from(TABLE.photos)
      .select('*')
      .eq('user_id', userId);
    if (error) throw new Error(`Fotos: ${errorMessage(error)}`);
    for (const raw of (data ?? []) as Record<string, unknown>[]) {
      const exerciseId = raw.exercise_id as string;
      const remoteUpdatedAt = (raw.updated_at as string) ?? nowIso();
      const remoteDeletedAt = (raw.deleted_at as string | null) ?? null;
      const remotePath = (raw.storage_path as string) ?? '';
      const local = await db.photos.get(exerciseId);
      if (local && !isNewer(remoteUpdatedAt, local.updatedAt)) continue;

      if (remoteDeletedAt || !remotePath) {
        await db.photos.put({
          exerciseId,
          blob: null,
          mime: '',
          updatedAt: remoteUpdatedAt,
          storagePath: '',
          deletedAt: remoteDeletedAt ?? nowIso(),
        });
        changed++;
        continue;
      }

      const download = await supabase.storage.from(PHOTO_BUCKET).download(remotePath);
      if (download.error || !download.data) continue; // tenta de novo na próxima sincronização
      const blob = download.data;
      const record: PhotoRecord = {
        exerciseId,
        blob,
        mime: blob.type || 'image/jpeg',
        updatedAt: remoteUpdatedAt,
        storagePath: remotePath,
        deletedAt: null,
      };
      await putPhotoLocal(record, false);
      changed++;
    }
  }

  return changed;
}

// ---------------------------------------------------------------------------
// Orquestração
// ---------------------------------------------------------------------------

export interface SyncResult {
  ok: boolean;
  pushed: number;
  pulled: number;
  error?: string;
}

function sortOutbox(entries: OutboxEntry[]): OutboxEntry[] {
  return entries.sort((a, b) => {
    const byEntity = ENTITY_ORDER[a.entity] - ENTITY_ORDER[b.entity];
    return byEntity !== 0 ? byEntity : a.queuedAt.localeCompare(b.queuedAt);
  });
}

let syncing = false;

export async function syncNow(userId: string): Promise<SyncResult> {
  if (syncing) return { ok: true, pushed: 0, pulled: 0 };
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, pushed: 0, pulled: 0, error: 'Sem conexão' };
  }
  syncing = true;
  let pushed = 0;
  let pulled = 0;
  try {
    // Várias passagens: se algo novo entrou na fila durante o envio, sobe também.
    for (let pass = 0; pass < 4; pass++) {
      const entries = sortOutbox(await db.outbox.toArray());
      if (entries.length === 0) break;
      for (const entry of entries) {
        await pushEntry(userId, entry);
        await removeOutboxIfUnchanged(entry);
        pushed++;
      }
    }
    pulled = await pullRemote(userId);
    await setMeta('lastSyncedAt', nowIso());
    return { ok: true, pushed, pulled };
  } catch (error) {
    return { ok: false, pushed, pulled, error: errorMessage(error) };
  } finally {
    syncing = false;
  }
}

/**
 * Chamado logo após o login: se o aparelho é novo, puxa o perfil existente da nuvem
 * antes de criar um perfil padrão (para não sobrescrever dados de outro celular).
 */
export async function bootstrapAccount(userId: string, email: string): Promise<LocalProfile> {
  const knownUser = await getMeta('localUserId');
  if (knownUser && knownUser !== userId) {
    await wipeLocalData();
  }
  await setMeta('localUserId', userId);
  await setMeta('accountEmail', email);

  let profile = await db.profiles.get(userId);
  if (!profile) {
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const { data } = await supabase.from(TABLE.profiles).select('*').eq('user_id', userId).maybeSingle();
        if (data) {
          profile = profileFromRemote(data as Record<string, unknown>);
          await putProfileLocal(profile, false);
        }
      } catch {
        // sem rede ou tabela ainda indisponível: segue com o perfil padrão abaixo
      }
    }
    profile = await db.profiles.get(userId);
  }

  if (!profile) {
    profile = makeDefaultProfile(userId, email);
    await putProfileLocal(profile, true);
  }
  return profile;
}

/** Perfil inicial (altura em centímetros). */
export function makeDefaultProfile(userId: string, email: string): LocalProfile {
  const now = nowIso();
  return {
    userId,
    email,
    displayName: 'Pedro',
    heightCm: 175,
    startWeightKg: 78,
    targetWeightKg: 72,
    createdAt: now,
    updatedAt: now,
  };
}

export { newId };
