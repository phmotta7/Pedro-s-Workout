'use client';

import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'motion/react';
import {
  Check,
  ChevronLeft,
  Clock,
  Copy,
  Dumbbell,
  Flame,
  LoaderCircle,
  MoreHorizontal,
  Moon,
  Pencil,
  Play,
  Repeat2,
  Timer,
  Trash2,
  Undo2,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { exerciseById, workoutByNumber } from '@/lib/catalog';
import { db, newId, nowIso, putSessionLocal, putSetLogLocal, putSetLogsLocal } from '@/lib/db';
import { formatDuration, formatInt, formatKgNumber, ordinal, setsLabel } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { buildSessionExercises, sessionTotals, slotLogs } from '@/lib/progression';
import {
  baselineSetsFor,
  deleteLogFromSet,
  duplicateLogInSet,
  editLogInSet,
  setsAfterChange,
  withSlotSets,
  type SetValues,
  type SetsChange,
} from '@/lib/sets';
import type {
  LocalProfile,
  SessionExercise,
  SetLog,
  WorkoutSession,
} from '@/lib/types';
import { BottomSheet, useBackDismiss } from './BottomSheet';
import { BusySheet } from './BusySheet';
import { DemoSheet } from './DemoSheet';
import { CurtainPhoto, ExerciseImage, useExercisePhoto } from './ExerciseMedia';
import { RubberScroll } from './RubberScroll';
import { useToast } from './Toast';
import { MorphIcon, Pill } from './ui';

// ---------------------------------------------------------------------------
// Utilitários de entrada numérica
// ---------------------------------------------------------------------------

function parseDraft(value: string): number {
  const normalized = value.trim().replace(',', '.');
  if (!normalized) return NaN;
  return Number(normalized);
}

function editableNumber(value: number): string {
  return String(Math.round(value * 10) / 10).replace('.', ',');
}

function sanitizeDecimal(value: string): string {
  const cleaned = value.replace(/[^\d.,]/g, '').replace('.', ',');
  const [intPart, ...rest] = cleaned.split(',');
  if (rest.length === 0) return intPart.slice(0, 4);
  return `${intPart.slice(0, 4)},${rest.join('').slice(0, 2)}`;
}

function sanitizeInteger(value: string): string {
  return value.replace(/\D/g, '').slice(0, 3);
}

// ---------------------------------------------------------------------------
// Card de exercício
// ---------------------------------------------------------------------------

function ExerciseCard({
  index,
  slot,
  expanded,
  active,
  logs,
  onToggle,
  onDemo,
  onBusy,
  onUndo,
  onEditLog,
}: {
  index: number;
  slot: SessionExercise;
  expanded: boolean;
  active: boolean;
  logs: SetLog[];
  onToggle: (index: number) => void;
  onDemo: (exerciseId: string) => void;
  onBusy: (index: number) => void;
  onUndo: (index: number) => void;
  onEditLog: (log: SetLog) => void;
}) {
  const isDone = logs.length >= slot.sets;
  const currentDef = exerciseById(slot.performedId);
  const plannedDef = exerciseById(slot.exerciseId);
  const { hasCustom } = useExercisePhoto(slot.performedId);
  const lastLog = logs.length > 0 ? logs[logs.length - 1] : null;
  const bodyId = `exercise-body-${index}`;

  const kicker = active && !isDone
    ? `SÉRIE ${logs.length + 1} DE ${slot.sets}`
    : isDone
      ? 'CONCLUÍDO'
      : `${setsLabel(slot.sets)} · ${ordinal(index + 1)} EXERCÍCIO`;

  const targetText =
    slot.targetWeight == null
      ? `1ª vez · meta ${slot.targetReps} reps (${slot.low}–${slot.high})`
      : `${formatKgNumber(slot.targetWeight)} kg × ${slot.targetReps} reps · faixa ${slot.low}–${slot.high}`;

  return (
    <motion.article
      layout="position"
      className={`exercise-card${expanded ? ' is-expanded' : ''}${active ? ' is-current' : ''}${isDone ? ' is-done' : ''}`}
      transition={{ type: 'spring', bounce: 0, duration: 0.34 }}
    >
      <button
        type="button"
        className="exercise-card-head"
        onClick={() => onToggle(index)}
        aria-expanded={expanded}
        aria-controls={bodyId}
      >
        <span className="exercise-index" aria-hidden="true">
          {isDone ? <Check size={17} strokeWidth={3} /> : String(index + 1).padStart(2, '0')}
        </span>
        <ExerciseImage exerciseId={slot.performedId} className="exercise-thumb" alt="" />
        <span className="exercise-card-title">
          <span className="exercise-card-kicker">{kicker}</span>
          <strong>{currentDef.name}</strong>
          {slot.swapped && <small>Trocado · no lugar de {plannedDef.name}</small>}
          <span className="exercise-target">{targetText}</span>
        </span>
        <span className="exercise-card-side">
          <span className="set-dots" aria-label={`${logs.length} de ${slot.sets} séries concluídas`}>
            {Array.from({ length: slot.sets }).map((_, i) => (
              <i key={i} className={i < logs.length ? 'is-on' : ''} />
            ))}
          </span>
          <MorphIcon name={expanded ? 'chevronUp' : 'chevronDown'} size={20} />
        </span>
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            key="body"
            id={bodyId}
            className="exercise-body-wrap"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.2, 0, 0, 1] }}
          >
            <div className="exercise-body">
              <div className="exercise-photo-wrap">
                <CurtainPhoto
                  exerciseId={slot.performedId}
                  className="exercise-photo"
                  alt={`${hasCustom ? 'Foto da sua academia' : 'Imagem de referência'}: ${currentDef.name}`}
                />
                <span className={`photo-tag${hasCustom ? ' photo-tag--custom' : ''}`}>
                  {hasCustom ? 'Sua academia' : 'Imagem de referência'}
                </span>
              </div>

              <div className="exercise-facts">
                <div>
                  <span>Séries hoje</span>
                  <strong>{slot.sets}</strong>
                </div>
                <div>
                  <span>Repetições</span>
                  <strong>
                    {slot.low}–{slot.high}
                  </strong>
                </div>
                <div>
                  <span>Alvo de hoje</span>
                  <strong>
                    {slot.targetWeight == null
                      ? `${slot.targetReps} reps`
                      : `${formatKgNumber(slot.targetWeight)} kg × ${slot.targetReps}`}
                  </strong>
                </div>
              </div>

              <p className="exercise-equipment">
                <Dumbbell size={15} aria-hidden="true" /> {currentDef.equipment}
              </p>
              {slot.swapped && (
                <p className="exercise-swap-note">
                  Este lugar do plano é de <strong>{plannedDef.name}</strong>. A carga e a progressão continuam ligadas a
                  ele; o histórico de hoje fica registrado em {currentDef.name}.
                </p>
              )}

              <ol className="exercise-steps">
                {currentDef.steps.map((step, stepIndex) => (
                  <li key={stepIndex}>
                    <span>{stepIndex + 1}</span>
                    <p>{step}</p>
                  </li>
                ))}
              </ol>
              {currentDef.cue && <p className="exercise-cue">{currentDef.cue}</p>}
              {currentDef.muscles && <p className="muscles-line">Trabalha: {currentDef.muscles}</p>}

              {logs.length > 0 && (
                <div className="logged-sets" aria-label="Séries registradas">
                  {logs.map((log) => (
                    <button
                      key={log.id}
                      type="button"
                      className="logged-chip logged-chip--action"
                      onClick={() => onEditLog(log)}
                      aria-label={`Série ${log.setIndex + 1}: ${formatKgNumber(log.weight)} kg por ${log.reps} repetições. Editar, duplicar ou apagar.`}
                    >
                      <Check size={13} strokeWidth={3} aria-hidden="true" /> S{log.setIndex + 1} ·{' '}
                      {formatKgNumber(log.weight)} kg × {log.reps}
                      <Pencil size={11} strokeWidth={2.4} className="logged-chip-edit" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}

              <div className="exercise-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onDemo(slot.performedId)}
                >
                  <Play size={16} /> Demonstração e vídeo
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onBusy(index)}>
                  <Repeat2 size={16} /> Máquina ocupada
                </button>
              </div>

              {lastLog && (
                <button
                  type="button"
                  className="text-action text-action--muted exercise-undo"
                  onClick={() => onUndo(index)}
                >
                  <Undo2 size={15} /> Desfazer última série ({formatKgNumber(lastLog.weight)} kg × {lastLog.reps})
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}

// ---------------------------------------------------------------------------
// Controles de carga e repetições
// ---------------------------------------------------------------------------

function Stepper({
  label,
  suffix,
  value,
  onChange,
  onMinus,
  onPlus,
  min,
  decreaseLabel,
  increaseLabel,
  inputMode = 'decimal',
}: {
  label: string;
  suffix: string;
  value: string;
  onChange: (value: string) => void;
  onMinus: () => void;
  onPlus: () => void;
  min: number;
  decreaseLabel: string;
  increaseLabel: string;
  inputMode?: 'decimal' | 'numeric';
}) {
  return (
    <div className="stepper">
      <span className="stepper-label">{label}</span>
      <div className="stepper-row">
        <button type="button" className="stepper-btn" onClick={onMinus} aria-label={decreaseLabel}>
          <MorphIcon name="minus" size={20} />
        </button>
        <label className="stepper-value">
          <input
            type="text"
            inputMode={inputMode}
            autoComplete="off"
            enterKeyHint="done"
            aria-label={label}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
          />
          <span>{suffix}</span>
        </label>
        <button type="button" className="stepper-btn" onClick={onPlus} aria-label={increaseLabel}>
          <MorphIcon name="plus" size={20} />
        </button>
      </div>
      <span className="visually-hidden">Valor mínimo {min}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Janela de edição de uma série registrada
// ---------------------------------------------------------------------------

function SetEditorSheet({
  open,
  log,
  exerciseName,
  onClose,
  onSave,
  onDuplicate,
  onDelete,
}: {
  open: boolean;
  log: SetLog;
  exerciseName: string;
  onClose: () => void;
  onSave: (values: SetValues) => Promise<void>;
  onDuplicate: (values: SetValues) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [weightDraft, setWeightDraft] = useState(() => editableNumber(log.weight));
  const [repsDraft, setRepsDraft] = useState(() => String(log.reps));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'duplicate' | 'delete' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  function readValues(): SetValues | null {
    const weightRaw = parseDraft(weightDraft);
    const repsRaw = parseDraft(repsDraft);
    if (!Number.isFinite(weightRaw) || weightRaw < 0 || weightRaw > 600) {
      setError('Confira a carga: use um número entre 0 e 600 kg.');
      haptic([18, 40, 18]);
      return null;
    }
    if (!Number.isFinite(repsRaw) || repsRaw < 1 || repsRaw > 200) {
      setError('Confira as repetições: use um número inteiro a partir de 1.');
      haptic([18, 40, 18]);
      return null;
    }
    return { weight: Math.round(weightRaw * 10) / 10, reps: Math.round(repsRaw) };
  }

  function bumpWeight(delta: number) {
    const current = parseDraft(weightDraft);
    const base = Number.isFinite(current) ? current : 0;
    setWeightDraft(editableNumber(Math.max(0, Math.min(600, Math.round((base + delta) * 10) / 10))));
    setError(null);
    haptic(5);
  }

  function bumpReps(delta: number) {
    const current = parseDraft(repsDraft);
    const base = Number.isFinite(current) ? Math.round(current) : 1;
    setRepsDraft(String(Math.max(1, Math.min(200, base + delta))));
    setError(null);
    haptic(5);
  }

  async function run(kind: 'save' | 'duplicate' | 'delete', action: () => Promise<void>) {
    if (busy) return;
    setError(null);
    setBusy(kind);
    try {
      await action();
    } catch {
      haptic([20, 40, 20]);
      setError(
        kind === 'delete'
          ? 'Não foi possível apagar a série agora. Tente novamente.'
          : 'Não foi possível salvar a série agora. Tente novamente.',
      );
      setBusy(null);
    }
  }

  function handleSave() {
    const values = readValues();
    if (!values) return;
    void run('save', () => onSave(values));
  }

  function handleDuplicate() {
    const values = readValues();
    if (!values) return;
    void run('duplicate', () => onDuplicate(values));
  }

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      dismissible={busy === null}
      eyebrow={exerciseName}
      title={`Série ${log.setIndex + 1}`}
    >
      <p className="sheet-lead">
        Ajuste a carga e as repetições desta série. Você pode salvar as alterações, duplicar (cria uma cópia logo
        depois e soma uma série ao exercício) ou apagar.
      </p>
      {error && (
        <p className="banner banner--error" role="alert">
          {error}
        </p>
      )}
      <div className="dock-controls set-editor-controls">
        <Stepper
          label="Carga"
          suffix="kg"
          value={weightDraft}
          onChange={(v) => {
            setWeightDraft(sanitizeDecimal(v));
            setError(null);
          }}
          onMinus={() => bumpWeight(-2.5)}
          onPlus={() => bumpWeight(2.5)}
          min={0}
          decreaseLabel="Diminuir carga em 2,5 kg"
          increaseLabel="Aumentar carga em 2,5 kg"
        />
        <Stepper
          label="Repetições"
          suffix="reps"
          value={repsDraft}
          onChange={(v) => {
            setRepsDraft(sanitizeInteger(v));
            setError(null);
          }}
          onMinus={() => bumpReps(-1)}
          onPlus={() => bumpReps(1)}
          min={1}
          decreaseLabel="Diminuir uma repetição"
          increaseLabel="Aumentar uma repetição"
          inputMode="numeric"
        />
      </div>

      {confirmDelete ? (
        <div className="set-delete-confirm">
          <p className="sheet-lead" role="alert">
            Apagar a série {log.setIndex + 1}? Ela sai do treino e do volume, e as séries seguintes voltam um número.
            Essa ação não pode ser desfeita.
          </p>
          <div className="sheet-footer">
            <button
              type="button"
              className="btn btn-secondary btn-block"
              onClick={() => setConfirmDelete(false)}
              disabled={busy !== null}
            >
              Manter série
            </button>
            <button
              type="button"
              className="btn btn-danger btn-block"
              onClick={() => void run('delete', onDelete)}
              disabled={busy !== null}
            >
              {busy === 'delete' ? <LoaderCircle size={20} className="spin" /> : <Trash2 size={19} />}
              Apagar série {log.setIndex + 1}
            </button>
          </div>
        </div>
      ) : (
        <div className="sheet-footer">
          <button type="button" className="btn btn-primary btn-block" onClick={handleSave} disabled={busy !== null}>
            {busy === 'save' ? <LoaderCircle size={20} className="spin" /> : <Check size={20} strokeWidth={2.8} />}
            Salvar alterações
          </button>
          <div className="set-editor-row">
            <button type="button" className="btn btn-secondary" onClick={handleDuplicate} disabled={busy !== null}>
              {busy === 'duplicate' ? <LoaderCircle size={19} className="spin" /> : <Copy size={18} />}
              Duplicar série
            </button>
            <button
              type="button"
              className="btn btn-ghost-danger"
              onClick={() => {
                haptic(6);
                setConfirmDelete(true);
              }}
              disabled={busy !== null}
              aria-label={`Apagar série ${log.setIndex + 1}`}
            >
              <Trash2 size={18} /> Apagar
            </button>
          </div>
        </div>
      )}
    </BottomSheet>
  );
}

// ---------------------------------------------------------------------------
// Tela principal do treino em andamento
// ---------------------------------------------------------------------------

export function ActiveWorkout({
  session,
  allLogs,
  allSessions,
  profile,
  onExit,
  onFinished,
  onDiscarded,
}: {
  session: WorkoutSession;
  allLogs: SetLog[];
  allSessions: WorkoutSession[];
  profile: LocalProfile;
  onExit: () => void;
  onFinished: (sessionId: string) => void;
  onDiscarded: () => void;
}) {
  const toast = useToast();
  const reduceMotion = useReducedMotion();
  const workout = workoutByNumber(session.workoutNumber);

  useBackDismiss(true, onExit);

  const myLogs = useMemo(
    () => allLogs.filter((l) => l.sessionId === session.id && !l.deletedAt),
    [allLogs, session.id],
  );
  const totals = useMemo(() => sessionTotals(session, myLogs), [session, myLogs]);

  const logsForIndex = useCallback(
    (index: number): SetLog[] => {
      const slot = session.exercises[index];
      if (!slot) return [];
      return slotLogs(session.id, slot.exerciseId, myLogs);
    },
    [session, myLogs],
  );

  const firstIncomplete = useMemo(() => {
    for (let i = 0; i < session.exercises.length; i++) {
      if (logsForIndex(i).length < session.exercises[i].sets) return i;
    }
    return -1;
  }, [session.exercises, logsForIndex]);

  const [chosen, setChosen] = useState<number | null>(() => (firstIncomplete >= 0 ? firstIncomplete : null));
  const [expanded, setExpanded] = useState<number | null>(() => (firstIncomplete >= 0 ? firstIncomplete : 0));

  // O índice ativo é sempre um exercício ainda incompleto; se o escolhido terminou, cai no primeiro pendente.
  let activeIndex: number;
  if (chosen != null && chosen >= 0 && chosen < session.exercises.length) {
    activeIndex = logsForIndex(chosen).length < session.exercises[chosen].sets ? chosen : firstIncomplete;
  } else {
    activeIndex = firstIncomplete;
  }

  const activeSlot = activeIndex >= 0 ? session.exercises[activeIndex] : null;
  const activeSlotLogs = activeIndex >= 0 ? logsForIndex(activeIndex) : [];
  const activeSetNumber = activeSlotLogs.length;
  const activeLastLog = activeSlotLogs.length > 0 ? activeSlotLogs[activeSlotLogs.length - 1] : null;

  const [weightDraft, setWeightDraft] = useState(() =>
    activeSlot ? editableNumber(activeSlot.targetWeight ?? 0) : '0',
  );
  const [repsDraft, setRepsDraft] = useState(() => (activeSlot ? String(activeSlot.targetReps) : '10'));
  const [dockError, setDockError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Sempre que muda o exercício ativo, a série ou o alvo, os campos do dock são recarregados.
  // Ajuste de estado durante a renderização (padrão recomendado pelo React para "resetar"
  // estado local quando uma prop/chave derivada muda), sem efeito e sem render extra.
  const slotKey = activeSlot
    ? `${session.id}:${activeSlot.exerciseId}:${activeSlot.performedId}:${activeSetNumber}:${activeSlot.targetWeight ?? 'first'}:${activeSlot.targetReps}:${session.updatedAt}:${activeLastLog ? `${activeLastLog.id}:${activeLastLog.updatedAt}:${activeLastLog.weight}:${activeLastLog.reps}` : 'none'}`
    : `${session.id}:done:${session.exercises.length}`;
  const [draftKey, setDraftKey] = useState(slotKey);
  if (draftKey !== slotKey) {
    setDraftKey(slotKey);
    setDockError(null);
    if (activeSlot) {
      const last = activeSlotLogs.length > 0 ? activeSlotLogs[activeSlotLogs.length - 1] : null;
      const nextWeight = last ? last.weight : activeSlot.targetWeight ?? 0;
      const nextReps = last ? last.reps : activeSlot.targetReps;
      setWeightDraft(editableNumber(nextWeight));
      setRepsDraft(String(nextReps));
    }
  }

  // Relógio da sessão (atualiza a cada 30 s; suficiente para "52 min").
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  // Janelas
  const [demoExerciseId, setDemoExerciseId] = useState<string | null>(null);
  const [busyIndex, setBusyIndex] = useState<number | null>(null);
  // Editor de uma série registrada: o snapshot fica montado ao fechar para a animação de saída.
  const [editor, setEditor] = useState<{ slotIndex: number; log: SetLog; nonce: number } | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const editorNonce = useRef(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuMode, setMenuMode] = useState<'menu' | 'discard'>('menu');
  const [finishOpen, setFinishOpen] = useState(false);
  const [sleepDraft, setSleepDraft] = useState('');
  const [energyDraft, setEnergyDraft] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [finishError, setFinishError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [discarding, setDiscarding] = useState(false);

  const confirmControls = useAnimationControls();

  const scrollResetKey = `${session.kind}:${session.exercises.length}`;

  // -------------------------------------------------------------------------
  // Ações
  // -------------------------------------------------------------------------

  function toggleExpanded(index: number) {
    haptic(6);
    if (expanded === index) {
      setExpanded(null);
      return;
    }
    setExpanded(index);
    if (logsForIndex(index).length < session.exercises[index].sets) {
      setChosen(index);
    }
  }

  function adjustWeight(delta: number) {
    const base = Number.isFinite(parseDraft(weightDraft)) ? parseDraft(weightDraft) : 0;
    const next = Math.max(0, Math.min(600, Math.round((base + delta) * 10) / 10));
    setWeightDraft(editableNumber(next));
    haptic(5);
  }

  function adjustReps(delta: number) {
    const base = Number.isFinite(parseDraft(repsDraft)) ? Math.round(parseDraft(repsDraft)) : 0;
    const next = Math.max(1, Math.min(200, base + delta));
    setRepsDraft(String(next));
    haptic(5);
  }

  // Grava as séries alteradas e, se o total de séries do exercício mudou (duplicar/apagar),
  // atualiza também a sessão na mesma transação.
  async function persistSetChange(slotIndex: number, change: SetsChange, now: string) {
    const slot = session.exercises[slotIndex];
    if (!slot) throw new Error('Exercício não encontrado.');
    const nextSets = setsAfterChange(baselineSetsFor(session, slot), change.active.length);
    const updatedSession = withSlotSets(session, slotIndex, nextSets, now);
    await putSetLogsLocal(change.writes, updatedSession !== session ? updatedSession : undefined);
  }

  function openSetEditor(slotIndex: number, log: SetLog) {
    haptic(8);
    editorNonce.current += 1;
    setEditor({ slotIndex, log, nonce: editorNonce.current });
    setEditorOpen(true);
  }

  async function handleSaveSet(values: SetValues) {
    if (!editor) return;
    const { slotIndex, log } = editor;
    const now = nowIso();
    const change = editLogInSet(logsForIndex(slotIndex), log.id, values, now);
    if (!change) throw new Error('Série não encontrada.');
    if (change.writes.length === 0) {
      setEditorOpen(false);
      return;
    }
    await persistSetChange(slotIndex, change, now);
    haptic(10);
    toast(`Série ${log.setIndex + 1} atualizada.`, 'success');
    setEditorOpen(false);
    setExpanded(slotIndex);
  }

  async function handleDuplicateSet(values: SetValues) {
    if (!editor) return;
    const { slotIndex, log } = editor;
    const now = nowIso();
    const change = duplicateLogInSet(logsForIndex(slotIndex), log.id, newId(), now, values);
    if (!change) throw new Error('Série não encontrada.');
    await persistSetChange(slotIndex, change, now);
    haptic(12);
    toast(`Série ${log.setIndex + 1} duplicada.`);
    setEditorOpen(false);
    setChosen(slotIndex);
    setExpanded(slotIndex);
  }

  async function handleDeleteSet() {
    if (!editor) return;
    const { slotIndex, log } = editor;
    const now = nowIso();
    const change = deleteLogFromSet(logsForIndex(slotIndex), log.id, now);
    if (!change) throw new Error('Série não encontrada.');
    await persistSetChange(slotIndex, change, now);
    haptic(12);
    toast(`Série ${log.setIndex + 1} apagada.`);
    setEditorOpen(false);
    setChosen(slotIndex);
    setExpanded(slotIndex);
  }

  async function handleUndo(index: number) {
    const logs = logsForIndex(index);
    if (logs.length === 0) return;
    const last = logs[logs.length - 1];
    const now = nowIso();
    const change = deleteLogFromSet(logs, last.id, now);
    if (!change) return;
    haptic(8);
    try {
      await persistSetChange(index, change, now);
      setChosen(index);
      setExpanded(index);
      toast('Última série removida.');
    } catch {
      toast('Não foi possível desfazer agora.', 'error');
    }
  }

  async function handleConfirmSet() {
    if (saving) return;
    if (!activeSlot || activeIndex < 0) {
      openFinish();
      return;
    }
    const weight = parseDraft(weightDraft);
    const repsRaw = parseDraft(repsDraft);
    if (!Number.isFinite(weight) || weight < 0 || weight > 600) {
      setDockError('Confira a carga: use um número entre 0 e 600 kg.');
      haptic([18, 40, 18]);
      return;
    }
    if (!Number.isFinite(repsRaw) || repsRaw < 1 || repsRaw > 200) {
      setDockError('Confira as repetições: use um número inteiro a partir de 1.');
      haptic([18, 40, 18]);
      return;
    }
    const reps = Math.round(repsRaw);
    const roundedWeight = Math.round(weight * 10) / 10;
    setDockError(null);
    setSaving(true);
    if (typeof document !== 'undefined') {
      const focused = document.activeElement as HTMLElement | null;
      focused?.blur?.();
    }

    const now = nowIso();
    const setIndex = activeSlotLogs.length;
    const log: SetLog = {
      id: newId(),
      sessionId: session.id,
      exerciseId: activeSlot.exerciseId,
      performedId: activeSlot.performedId,
      performedName: exerciseById(activeSlot.performedId).name,
      setIndex,
      weight: roundedWeight,
      reps,
      targetWeight: activeSlot.targetWeight,
      targetReps: activeSlot.targetReps,
      completedAt: now,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    try {
      await putSetLogLocal(log);
      haptic(14);
      if (session.exercises[activeIndex] && setIndex + 1 >= activeSlot.sets) {
        // Exercício concluído: pula para o próximo pendente (dando a volta no ciclo do treino).
        const total = session.exercises.length;
        let next = -1;
        for (let step = 1; step <= total; step++) {
          const candidate = (activeIndex + step) % total;
          const done = candidate === activeIndex ? setIndex + 1 : logsForIndex(candidate).length;
          if (done < session.exercises[candidate].sets) {
            next = candidate;
            break;
          }
        }
        if (next >= 0) {
          setChosen(next);
          setExpanded(next);
        } else {
          setChosen(null);
        }
      }
      if (!reduceMotion) {
        void confirmControls.start({
          scale: [1, 0.965, 1.03, 1],
          transition: { duration: 0.34, times: [0, 0.3, 0.65, 1], ease: 'easeOut' },
        });
      }
    } catch {
      setDockError('Não foi possível registrar a série. Tente novamente.');
      haptic([20, 40, 20]);
    } finally {
      setSaving(false);
    }
  }

  async function handleSwap(exerciseId: string) {
    if (busyIndex == null) return;
    const index = busyIndex;
    const nextDef = exerciseById(exerciseId);
    const updated: WorkoutSession = {
      ...session,
      exercises: session.exercises.map((ex, i) =>
        i === index
          ? {
              ...ex,
              performedId: exerciseId,
              performedName: nextDef.name,
              swapped: exerciseId !== ex.exerciseId,
            }
          : ex,
      ),
      updatedAt: nowIso(),
    };
    try {
      await putSessionLocal(updated);
      setBusyIndex(null);
      setChosen(index);
      setExpanded(index);
      haptic(10);
      toast(
        exerciseId === session.exercises[index].exerciseId
          ? `De volta ao original: ${nextDef.name}`
          : `Trocado para ${nextDef.name}`,
        'success',
      );
    } catch {
      toast('Não foi possível trocar o exercício.', 'error');
    }
  }

  async function handlePlanB() {
    if (busyIndex == null) return;
    if (myLogs.length > 0) {
      toast('O Plano B só pode ser ativado antes da primeira série.', 'error');
      return;
    }
    const planned = buildSessionExercises(session.planWeek, session.workoutNumber, 'plan_b', allSessions, allLogs);
    const updated: WorkoutSession = {
      ...session,
      kind: 'plan_b',
      exercises: planned,
      updatedAt: nowIso(),
    };
    try {
      await putSessionLocal(updated);
      setBusyIndex(null);
      setChosen(0);
      setExpanded(0);
      haptic(12);
      toast('Plano B ativado: menos séries, mesmo treino.', 'success');
    } catch {
      toast('Não foi possível ativar o Plano B.', 'error');
    }
  }

  function openFinish() {
    if (totals.setsDone === 0) {
      toast('Registre pelo menos uma série antes de finalizar.', 'error');
      return;
    }
    setMenuOpen(false);
    setFinishError(null);
    setFinishOpen(true);
  }

  async function handleFinish() {
    if (finishing) return;
    if (totals.setsDone === 0) {
      setFinishError('Registre pelo menos uma série ou descarte o treino.');
      return;
    }
    let sleep: number | null = null;
    if (sleepDraft.trim()) {
      const parsed = parseDraft(sleepDraft);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 24) {
        setFinishError('Confira o sono: use um número de horas entre 0 e 24.');
        return;
      }
      sleep = Math.round(parsed * 10) / 10;
    }
    setFinishError(null);
    setFinishing(true);
    const now = nowIso();
    try {
      await putSessionLocal({
        ...session,
        status: 'completed',
        completedAt: now,
        sleepHours: sleep,
        energy: energyDraft,
        note: noteDraft.trim().slice(0, 280),
        updatedAt: now,
      });
      haptic([12, 40, 24]);
      setFinishOpen(false);
      onFinished(session.id);
    } catch {
      setFinishError('Não foi possível concluir o treino. Tente novamente.');
    } finally {
      setFinishing(false);
    }
  }

  async function handleDiscard() {
    if (discarding) return;
    setDiscarding(true);
    const now = nowIso();
    try {
      const logs = await db.setLogs.where('sessionId').equals(session.id).toArray();
      for (const log of logs) {
        if (!log.deletedAt) await putSetLogLocal({ ...log, deletedAt: now, updatedAt: now });
      }
      await putSessionLocal({ ...session, status: 'discarded', deletedAt: now, updatedAt: now });
      setMenuOpen(false);
      haptic(16);
      onDiscarded();
    } catch {
      toast('Não foi possível descartar o treino.', 'error');
      setDiscarding(false);
    }
  }

  // -------------------------------------------------------------------------
  // Textos derivados
  // -------------------------------------------------------------------------

  const doneCount = useMemo(
    () => session.exercises.map((_, i) => logsForIndex(i).length),
    [session.exercises, logsForIndex],
  );

  const progressFraction = totals.setsPlanned > 0 ? Math.min(1, totals.setsDone / totals.setsPlanned) : 0;
  const elapsed = formatDuration(session.startedAt, new Date(clock).toISOString());
  const eyebrow = `SEMANA ${String(session.planWeek).padStart(2, '0')} · ${ordinal(session.workoutNumber)} TREINO`;
  const busySlot = busyIndex != null ? session.exercises[busyIndex] ?? null : null;

  const activeTargetLine = activeSlot
    ? activeSlot.targetWeight == null
      ? `1ª vez neste exercício · comece leve · meta ${activeSlot.targetReps} reps`
      : `Alvo de hoje: ${formatKgNumber(activeSlot.targetWeight)} kg × ${activeSlot.targetReps} reps (faixa ${activeSlot.low}–${activeSlot.high})`
    : `${totals.exercisesDone} de ${session.exercises.length} exercícios completos · volume ${formatInt(totals.volume)} kg`;

  const energyOptions: Array<{ value: number; label: string }> = [
    { value: 1, label: 'Arrastando' },
    { value: 2, label: 'Baixa' },
    { value: 3, label: 'Ok' },
    { value: 4, label: 'Boa' },
    { value: 5, label: 'Ótima' },
  ];

  return (
    <div className="active-overlay" role="dialog" aria-modal="true" aria-label={`${workout.title} em andamento`}>
      <div className="active-frame">
        <header className="active-top">
          <button type="button" className="icon-btn icon-btn--solid" onClick={onExit} aria-label="Sair e continuar depois">
            <ChevronLeft size={24} strokeWidth={2.2} />
          </button>
          <div className="active-top-title">
            <span className="eyebrow">
              {eyebrow}
              {session.kind === 'plan_b' && <Pill tone="accent">Plano B</Pill>}
            </span>
            <h1>{workout.title}</h1>
          </div>
          <button
            type="button"
            className="icon-btn icon-btn--solid"
            onClick={() => {
              setMenuMode('menu');
              setMenuOpen(true);
            }}
            aria-label="Menu do treino"
          >
            <MoreHorizontal size={24} strokeWidth={2.2} />
          </button>
        </header>

        <div className="active-meta-bar">
          <div className="active-progress" aria-hidden="true">
            <span style={{ width: `${Math.round(progressFraction * 100)}%` }} />
          </div>
          <div className="active-meta">
            <span>
              <Clock size={14} /> {elapsed}
            </span>
            <span>
              <Dumbbell size={14} /> {totals.setsDone} de {totals.setsPlanned} séries
            </span>
            <span>
              <Flame size={14} /> {formatInt(totals.volume)} kg
            </span>
          </div>
        </div>

        <RubberScroll resetKey={scrollResetKey} className="active-scroll" ariaLabel="Exercícios do treino">
          <div className="active-list">
            <p className="active-list-hint">
              {session.kind === 'plan_b'
                ? 'Plano B: menos séries e os exercícios principais. Sem cronômetro de descanso — descanse o tempo que precisar.'
                : 'Toque em um exercício para ver a foto, o passo a passo e trocar se a máquina estiver ocupada. Toque numa série registrada para editar, duplicar ou apagar.'}
            </p>
            {session.exercises.map((slot, index) => (
              <ExerciseCard
                key={`${slot.exerciseId}-${index}`}
                index={index}
                slot={slot}
                expanded={expanded === index}
                active={activeIndex === index}
                logs={myLogs.filter((l) => l.exerciseId === slot.exerciseId).sort((a, b) => a.setIndex - b.setIndex)}
                onToggle={toggleExpanded}
                onDemo={(id) => setDemoExerciseId(id)}
                onBusy={(i) => setBusyIndex(i)}
                onUndo={(i) => void handleUndo(i)}
                onEditLog={(log) => openSetEditor(index, log)}
              />
            ))}
            <div className="active-list-end">
              <p>
                Fim da lista · {doneCount.filter((n, i) => n >= session.exercises[i].sets).length} de{' '}
                {session.exercises.length} exercícios completos
              </p>
            </div>
          </div>
        </RubberScroll>

        <motion.footer className="dock" layout={false}>
          {activeSlot ? (
            <>
              <div className="dock-head">
                <div className="dock-head-text">
                  <span className="dock-kicker">
                    SÉRIE {activeSetNumber + 1} DE {activeSlot.sets} · {activeIndex + 1}º {exerciseById(activeSlot.performedId).name}
                  </span>
                  <span className="dock-target">{activeTargetLine}</span>
                </div>
              </div>
              <div className="dock-controls">
                <Stepper
                  label="Carga"
                  suffix="kg"
                  value={weightDraft}
                  onChange={(v) => {
                    setWeightDraft(sanitizeDecimal(v));
                    setDockError(null);
                  }}
                  onMinus={() => adjustWeight(-2.5)}
                  onPlus={() => adjustWeight(2.5)}
                  min={0}
                  decreaseLabel="Diminuir carga em 2,5 kg"
                  increaseLabel="Aumentar carga em 2,5 kg"
                />
                <Stepper
                  label="Repetições"
                  suffix="reps"
                  value={repsDraft}
                  onChange={(v) => {
                    setRepsDraft(sanitizeInteger(v));
                    setDockError(null);
                  }}
                  onMinus={() => adjustReps(-1)}
                  onPlus={() => adjustReps(1)}
                  min={1}
                  decreaseLabel="Diminuir uma repetição"
                  increaseLabel="Aumentar uma repetição"
                  inputMode="numeric"
                />
              </div>
              {dockError && (
                <p className="dock-error" role="alert">
                  {dockError}
                </p>
              )}
              <div className="dock-cta-row">
                <motion.button
                  type="button"
                  className="btn btn-primary btn-confirm"
                  onClick={() => void handleConfirmSet()}
                  disabled={saving}
                  animate={confirmControls}
                  whileTap={{ scale: 0.975 }}
                >
                  {saving ? <LoaderCircle size={20} className="spin" /> : <Check size={21} strokeWidth={2.8} />}
                  Confirmar série {activeSetNumber + 1}
                </motion.button>
                {activeSlotLogs.length > 0 && (
                  <button
                    type="button"
                    className="dock-undo"
                    onClick={() => void handleUndo(activeIndex)}
                    aria-label="Desfazer última série"
                  >
                    <Undo2 size={20} />
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="dock-head">
                <div className="dock-head-text">
                  <span className="dock-kicker dock-kicker--done">
                    <Check size={14} strokeWidth={3} /> TREINO COMPLETO
                  </span>
                  <span className="dock-target">{activeTargetLine}</span>
                </div>
              </div>
              <div className="dock-cta-row">
                <motion.button
                  type="button"
                  className="btn btn-primary btn-confirm"
                  onClick={openFinish}
                  animate={confirmControls}
                  whileTap={{ scale: 0.975 }}
                >
                  <Check size={21} strokeWidth={2.8} /> Finalizar treino
                </motion.button>
              </div>
            </>
          )}
        </motion.footer>
      </div>

      <DemoSheet
        open={demoExerciseId !== null}
        onClose={() => setDemoExerciseId(null)}
        exerciseId={demoExerciseId ?? 'supino-reto-barra'}
        contextLabel="Como fazer"
      />

      {editor && (
        <SetEditorSheet
          key={`${editor.log.id}:${editor.nonce}`}
          open={editorOpen}
          log={editor.log}
          exerciseName={exerciseById(editor.log.performedId).name}
          onClose={() => setEditorOpen(false)}
          onSave={handleSaveSet}
          onDuplicate={handleDuplicateSet}
          onDelete={handleDeleteSet}
        />
      )}

      <BusySheet
        open={busyIndex !== null}
        onClose={() => setBusyIndex(null)}
        slot={busySlot}
        logsForSlot={busySlot ? logsForIndex(busyIndex ?? 0) : []}
        hasAnySets={myLogs.length > 0}
        sessionKind={session.kind}
        onSwap={(id) => void handleSwap(id)}
        onRevert={() => {
          if (busySlot) void handleSwap(busySlot.exerciseId);
        }}
        onPlanB={() => void handlePlanB()}
      />

      {/* Menu do treino / confirmação de descarte */}
      <BottomSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        eyebrow={menuMode === 'discard' ? 'Descartar treino' : eyebrow}
        title={menuMode === 'discard' ? 'Descartar este treino?' : workout.title}
      >
        {menuMode === 'menu' ? (
          <div className="menu-list">
            <p className="sheet-lead">
              {totals.setsDone} de {totals.setsPlanned} séries registradas · {formatInt(totals.volume)} kg de volume ·{' '}
              {elapsed}.
            </p>
            {activeSlot && (
              <button type="button" className="menu-row" onClick={() => setMenuOpen(false)}>
                <span className="menu-row-icon">
                  <Dumbbell size={19} />
                </span>
                <span>
                  <strong>Voltar ao treino</strong>
                  <small>Continuar de onde parou</small>
                </span>
              </button>
            )}
            <button
              type="button"
              className="menu-row"
              onClick={openFinish}
              disabled={totals.setsDone === 0}
            >
              <span className="menu-row-icon menu-row-icon--accent">
                <Check size={19} />
              </span>
              <span>
                <strong>Finalizar treino</strong>
                <small>
                  {totals.setsDone === 0
                    ? 'Registre pelo menos uma série primeiro'
                    : 'Informar sono e energia e concluir'}
                </small>
              </span>
            </button>
            <button
              type="button"
              className="menu-row"
              onClick={() => {
                setMenuOpen(false);
                onExit();
              }}
            >
              <span className="menu-row-icon">
                <Timer size={19} />
              </span>
              <span>
                <strong>Sair e continuar depois</strong>
                <small>O treino fica em andamento na tela inicial</small>
              </span>
            </button>
            <button
              type="button"
              className="menu-row menu-row--danger"
              onClick={() => setMenuMode('discard')}
            >
              <span className="menu-row-icon">
                <Trash2 size={19} />
              </span>
              <span>
                <strong>Descartar treino</strong>
                <small>Apaga as séries de hoje e não conta no ciclo</small>
              </span>
            </button>
          </div>
        ) : (
          <div className="discard-confirm">
            <p className="sheet-lead">
              {totals.setsDone === 1
                ? 'A série registrada será apagada e o treino não conta no ciclo de 5.'
                : `As ${totals.setsDone} séries registradas serão apagadas e o treino não conta no ciclo de 5.`}{' '}
              Essa ação não pode ser desfeita.
            </p>
            <div className="sheet-footer">
              <button type="button" className="btn btn-secondary btn-block" onClick={() => setMenuMode('menu')}>
                Manter treino
              </button>
              <button
                type="button"
                className="btn btn-danger btn-block"
                onClick={() => void handleDiscard()}
                disabled={discarding}
              >
                {discarding ? <LoaderCircle size={20} className="spin" /> : <Trash2 size={19} />}
                Descartar treino
              </button>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Finalizar treino */}
      <BottomSheet
        open={finishOpen}
        onClose={() => {
          if (!finishing) setFinishOpen(false);
        }}
        eyebrow={eyebrow}
        title="Finalizar treino"
        size="tall"
      >
        <div className="finish-summary">
          <div>
            <span>Séries</span>
            <strong>
              {totals.setsDone}
              <small>/{totals.setsPlanned}</small>
            </strong>
          </div>
          <div>
            <span>Volume</span>
            <strong>{formatInt(totals.volume)} kg</strong>
          </div>
          <div>
            <span>Duração</span>
            <strong>{elapsed}</strong>
          </div>
        </div>

        {totals.setsDone < totals.setsPlanned && (
          <p className="sheet-note">
            Faltam {totals.setsPlanned - totals.setsDone} série{totals.setsPlanned - totals.setsDone === 1 ? '' : 's'} para
            completar a lista. Você pode finalizar assim mesmo: o treino conta no ciclo e as séries feitas ficam
            registradas.
          </p>
        )}

        {finishError && (
          <p className="banner banner--error" role="alert">
            {finishError}
          </p>
        )}

        <section className="finish-field">
          <div className="finish-label-row">
            <label htmlFor="finish-sleep" className="field-label">
              <Moon size={15} aria-hidden="true" /> Sono da noite passada
            </label>
            <span className="muted small">opcional</span>
          </div>
          <div className="sleep-row">
            <div className="input-affix">
              <input
                id="finish-sleep"
                type="text"
                inputMode="decimal"
                placeholder="Ex.: 7"
                value={sleepDraft}
                onChange={(e) => {
                  setSleepDraft(sanitizeDecimal(e.target.value));
                  setFinishError(null);
                }}
                autoComplete="off"
              />
              <span>h</span>
            </div>
            <div className="quick-chips">
              {[6, 7, 8].map((h) => (
                <button
                  key={h}
                  type="button"
                  className={`quick-chip${sleepDraft === String(h) ? ' is-active' : ''}`}
                  onClick={() => setSleepDraft(String(h))}
                >
                  {h} h
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="finish-field">
          <div className="finish-label-row">
            <span className="field-label">
              <Zap size={15} aria-hidden="true" /> Energia no treino
            </span>
            <span className="muted small">opcional</span>
          </div>
          <div className="energy-grid" role="group" aria-label="Nível de energia de 1 a 5">
            {energyOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`energy-btn${energyDraft === opt.value ? ' is-active' : ''}`}
                aria-pressed={energyDraft === opt.value}
                onClick={() => {
                  haptic(6);
                  setEnergyDraft((prev) => (prev === opt.value ? null : opt.value));
                }}
              >
                <strong>{opt.value}</strong>
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="finish-field">
          <div className="finish-label-row">
            <label htmlFor="finish-note" className="field-label">
              Anotação rápida
            </label>
            <span className="muted small">opcional</span>
          </div>
          <textarea
            id="finish-note"
            className="note-input"
            rows={2}
            maxLength={280}
            placeholder="Ex.: máquina de supino ocupada, usei halteres."
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
          />
        </section>

        <div className="sheet-footer">
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={() => void handleFinish()}
            disabled={finishing || totals.setsDone === 0}
          >
            {finishing ? <LoaderCircle size={20} className="spin" /> : <Check size={20} strokeWidth={2.8} />}
            Concluir treino
          </button>
          <p className="finish-profile-note">
            {profile.displayName} · Semana {session.planWeek} de 12 · {workout.title}
          </p>
        </div>
      </BottomSheet>
    </div>
  );
}
