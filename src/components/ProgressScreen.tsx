'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  CalendarDays,
  Check,
  CircleCheck,
  Clock,
  Dumbbell,
  Flame,
  Info,
  ListChecks,
  LoaderCircle,
  Moon,
  Pencil,
  Plus,
  Repeat2,
  Ruler,
  Scale,
  Target,
  Timer,
  Trash2,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  PLAN_NOTES,
  PLAN_WEEKS,
  WORKOUTS,
  WORKOUTS_PER_WEEK,
  effectiveSets,
  exerciseById,
  phaseForWeek,
  workoutByNumber,
} from '@/lib/catalog';
import { newId, nowIso, putMeasurementLocal } from '@/lib/db';
import {
  cn,
  formatDateFull,
  formatDateShort,
  formatInt,
  formatKgNumber,
  formatNumber,
  formatPercent,
  formatSigned,
  formatTime,
  ordinal,
  setsLabel,
  todayIso,
} from '@/lib/format';
import { haptic } from '@/lib/haptics';
import {
  completedSessions,
  latestMeasurementsByWeek,
  measurementStats,
  planPosition,
  sessionTotals,
  summarizeTotals,
  summarizeWeeks,
  type BodyRow,
  type MeasurementStats,
  type WeekStatus,
  type WeekSummary,
  type WeeksToTarget,
} from '@/lib/progression';
import type { LocalProfile, Measurement, PlanClosure, SetLog, WorkoutSession } from '@/lib/types';
import { BottomSheet } from './BottomSheet';
import { WeightLine, VolumeBars } from './Charts';
import { ExerciseImage } from './ExerciseMedia';
import { ConsistencySection, MuscleMapSection } from './ProgressInsights';
import { RubberScroll } from './RubberScroll';
import { SyncBadge } from './SyncBadge';
import { useToast } from './Toast';
import { MorphIcon, Pill, SectionTitle } from './ui';

export type ProgressTab = 'resumo' | 'corpo' | 'plano';

const TABS: Array<{ id: ProgressTab; label: string }> = [
  { id: 'resumo', label: 'Resumo' },
  { id: 'corpo', label: 'Corpo' },
  { id: 'plano', label: 'Plano' },
];

function parseDraft(value: string): number {
  const normalized = value.trim().replace(',', '.');
  if (!normalized) return NaN;
  return Number(normalized);
}

function statusTone(status: WeekStatus): 'accent' | 'outline' | 'danger' | 'neutral' {
  switch (status) {
    case 'Completa':
      return 'accent';
    case 'Encerrada':
      return 'outline';
    case 'Parcial':
      return 'outline';
    case 'Perdida':
      return 'danger';
    default:
      return 'neutral';
  }
}

function rateLabel(rate: number | null): string {
  if (rate == null) return '—';
  const rounded = Math.round(rate * 100) / 100;
  if (rounded === 0) return '0,00 kg/semana';
  return `${rounded > 0 ? '+' : '−'}${formatNumber(Math.abs(rounded), 2)} kg/semana`;
}

function weeksToTargetLabel(value: WeeksToTarget): string {
  if (value == null) return '—';
  if (value === 'achieved') return 'Meta atingida';
  if (value === 'stalled') return 'Sem ritmo de perda';
  return `${value} ${value === 1 ? 'semana' : 'semanas'}`;
}

// ---------------------------------------------------------------------------
// Resumo
// ---------------------------------------------------------------------------

function WeekSummaryCard({
  week,
  isCurrent,
  expanded,
  onToggle,
  weekSessions,
  logs,
}: {
  week: WeekSummary;
  isCurrent: boolean;
  expanded: boolean;
  onToggle: () => void;
  weekSessions: WorkoutSession[];
  logs: SetLog[];
}) {
  const bodyId = `week-body-${week.week}`;
  return (
    <article className={cn('week-card', expanded && 'is-expanded', isCurrent && 'is-current')}>
      <button type="button" className="week-head" onClick={onToggle} aria-expanded={expanded} aria-controls={bodyId}>
        <span className="week-badge">{String(week.week).padStart(2, '0')}</span>
        <span className="week-main">
          <strong>
            Semana {week.week}
            {isCurrent && week.workouts < WORKOUTS_PER_WEEK ? <em> · atual</em> : null}
          </strong>
          <span>
            {week.workouts}/{WORKOUTS_PER_WEEK} treinos
            {week.volume > 0 ? ` · ${formatInt(week.volume)} kg` : ''}
          </span>
        </span>
        <span className="week-side">
          <Pill tone={statusTone(week.status)}>{week.status}</Pill>
          <MorphIcon name={expanded ? 'chevronUp' : 'chevronDown'} size={19} />
        </span>
      </button>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            id={bodyId}
            className="week-body-wrap"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.26, ease: [0.2, 0, 0, 1] }}
          >
            <div className="week-body">
              <div className="mini-bar" aria-hidden="true">
                <span style={{ width: `${Math.round(week.pct * 100)}%` }} />
              </div>
              <div className="week-stats">
                <div>
                  <span>Treinos feitos</span>
                  <strong>
                    {week.workouts}/{WORKOUTS_PER_WEEK}
                  </strong>
                </div>
                <div>
                  <span>% da meta</span>
                  <strong>{formatPercent(week.pct)}</strong>
                </div>
                <div>
                  <span>Volume total</span>
                  <strong>{formatInt(week.volume)} kg</strong>
                </div>
                <div>
                  <span>Sono médio</span>
                  <strong>{week.avgSleep != null ? `${formatNumber(week.avgSleep, 1)} h` : '—'}</strong>
                </div>
                <div>
                  <span>Energia média</span>
                  <strong>{week.avgEnergy != null ? `${formatNumber(week.avgEnergy, 1)}/5` : '—'}</strong>
                </div>
              </div>

              {week.closed && week.workouts < WORKOUTS_PER_WEEK && (
                <p className="week-closed-note">
                  Semana encerrada antes dos {WORKOUTS_PER_WEEK} treinos: {week.skipped}{' '}
                  {week.skipped === 1 ? 'treino pulado' : 'treinos pulados'}, mantendo os {week.workouts}{' '}
                  {week.workouts === 1 ? 'feito' : 'feitos'} no histórico.
                </p>
              )}

              {weekSessions.length === 0 ? (
                <p className="week-empty">
                  {isCurrent
                    ? 'Nenhum treino concluído nesta semana ainda. Quando você concluir o primeiro, ele aparece aqui.'
                    : 'Nenhum treino concluído nesta semana.'}
                </p>
              ) : (
                <ul className="week-sessions">
                  {weekSessions.map((s) => {
                    const t = sessionTotals(s, logs);
                    const w = workoutByNumber(s.workoutNumber);
                    return (
                      <li key={s.id}>
                        <span className="week-session-date">
                          {formatDateShort(s.completedAt ?? s.updatedAt)} · {formatTime(s.completedAt ?? s.updatedAt)}
                        </span>
                        <div className="week-session-main">
                          <strong>
                            {ordinal(s.workoutNumber)} · {w.title}
                          </strong>
                          {s.kind === 'plan_b' && <Pill tone="accent">Plano B</Pill>}
                        </div>
                        <span className="week-session-meta">
                          {t.setsDone}/{t.setsPlanned} séries · {formatInt(t.volume)} kg
                          {s.sleepHours != null ? ` · sono ${formatNumber(s.sleepHours, 1)} h` : ''}
                          {s.energy != null ? ` · energia ${s.energy}/5` : ''}
                        </span>
                        {s.note && <span className="week-session-note">“{s.note}”</span>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </article>
  );
}

function ResumoTab({
  profile,
  sessions,
  logs,
  measurements,
  closures,
  onGoBody,
}: {
  profile: LocalProfile;
  sessions: WorkoutSession[];
  logs: SetLog[];
  measurements: Measurement[];
  closures: PlanClosure[];
  onGoBody: () => void;
}) {
  const pos = useMemo(() => planPosition(sessions, closures), [sessions, closures]);
  const weeks = useMemo(() => summarizeWeeks(sessions, logs, closures), [sessions, logs, closures]);
  const totals = useMemo(() => summarizeTotals(weeks), [weeks]);
  const stats = useMemo(() => measurementStats(measurements, profile), [measurements, profile]);
  const completed = useMemo(() => completedSessions(sessions), [sessions]);
  const [openWeek, setOpenWeek] = useState<number | null>(pos.week);

  const sessionsByWeek = useMemo(() => {
    const map = new Map<number, WorkoutSession[]>();
    for (const s of completed) {
      const list = map.get(s.planWeek) ?? [];
      list.push(s);
      map.set(s.planWeek, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.completedAt ?? a.updatedAt).localeCompare(b.completedAt ?? b.updatedAt));
    }
    return map;
  }, [completed]);

  const fullWeeks = weeks.filter((w) => w.workouts >= WORKOUTS_PER_WEEK || w.closed).length;
  const weekLabel = pos.planFinished ? 'Manutenção' : `Semana ${pos.week} de ${PLAN_WEEKS}`;
  const weekSub = pos.planFinished
    ? `Você concluiu as 12 semanas · ${pos.completedCount} treinos feitos · ciclo ${pos.cycle}`
    : `Ciclo ${pos.cycle} · ${pos.completedInWeek} de ${WORKOUTS_PER_WEEK} treinos nesta semana`;

  return (
    <div className="page progress-content">
      <section className="panel overview-panel" aria-labelledby="overview-title">
        <div className="overview-top">
          <div>
            <span className="eyebrow">SEU PROGRESSO</span>
            <h2 id="overview-title" className="overview-week">
              {weekLabel}
            </h2>
            <p className="overview-sub">{weekSub}</p>
          </div>
          <div className="overview-pct" aria-label={`${formatPercent(totals.pct)} da meta de 60 treinos`}>
            <strong>{formatPercent(totals.pct)}</strong>
            <span>da meta</span>
          </div>
        </div>
        <div
          className="big-bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={60}
          aria-valuenow={totals.workouts}
          aria-label="Treinos concluídos de 60"
        >
          <span style={{ width: `${Math.min(100, totals.pct * 100)}%` }} />
        </div>
        <p className="overview-caption">
          {totals.workouts} de {PLAN_WEEKS * WORKOUTS_PER_WEEK} treinos concluídos · meta de {WORKOUTS_PER_WEEK} por
          semana
        </p>

        <div className="stat-grid stat-grid--2">
          <div>
            <span>
              <Dumbbell size={14} /> Treinos feitos
            </span>
            <strong>
              {totals.workouts}
              <small>/{PLAN_WEEKS * WORKOUTS_PER_WEEK}</small>
            </strong>
          </div>
          <div>
            <span>
              <CircleCheck size={14} /> Semanas concluídas
            </span>
            <strong>
              {fullWeeks}
              <small>/{PLAN_WEEKS}</small>
            </strong>
          </div>
          <div>
            <span>
              <Flame size={14} /> Volume total
            </span>
            <strong>{formatInt(totals.volume)} kg</strong>
          </div>
          <div>
            <span>
              <Moon size={14} /> Sono médio
            </span>
            <strong>{totals.avgSleep != null ? `${formatNumber(totals.avgSleep, 1)} h` : '—'}</strong>
          </div>
          <div>
            <span>
              <Zap size={14} /> Energia média
            </span>
            <strong>{totals.avgEnergy != null ? `${formatNumber(totals.avgEnergy, 1)}/5` : '—'}</strong>
          </div>
          <div>
            <span>
              <TrendingUp size={14} /> Ritmo atual
            </span>
            <strong>{stats.rate != null ? rateLabel(stats.rate).replace(' kg/semana', ' kg/sem') : '—'}</strong>
          </div>
        </div>
      </section>

      <ConsistencySection sessions={sessions} />

      <MuscleMapSection sessions={sessions} logs={logs} week={pos.week} closures={closures} />

      <section className="panel projection-panel" aria-labelledby="projection-title">
        <div className="panel-head">
          <div>
            <span className="eyebrow">PROJEÇÃO AUTOMÁTICA</span>
            <h2 id="projection-title">Projeção para a semana 12</h2>
          </div>
          <TrendingUp size={19} className="panel-head-icon" aria-hidden="true" />
        </div>

        {stats.currentWeight == null ? (
          <>
            <p className="empty-copy">
              A projeção aparece quando você registra seu peso na aba Corpo. O peso inicial do perfil (
              {formatNumber(profile.startWeightKg, 1)} kg) já está guardado como ponto de partida.
            </p>
            <button type="button" className="btn btn-secondary btn-block" onClick={onGoBody}>
              <Scale size={18} /> Registrar meu peso
            </button>
          </>
        ) : (
          <>
            <div className="projection-main">
              <div>
                <strong className="projection-big">
                  {stats.projectedWeek12 != null ? formatNumber(stats.projectedWeek12, 1) : '—'}
                  <small> kg</small>
                </strong>
                <span className="projection-note">
                  {stats.projectedWeek12 == null
                    ? 'Registre outra pesagem em uma semana diferente para calcular o ritmo.'
                    : `Se manter o ritmo, seu peso na semana 12 será cerca de ${formatNumber(stats.projectedWeek12, 1)} kg.`}
                </span>
              </div>
              <span className={`pill ${stats.weeksToTarget === 'achieved' ? 'pill--accent' : 'pill--outline'}`}>
                <Target size={13} /> Meta {formatNumber(profile.targetWeightKg, 0)} kg
              </span>
            </div>

            <dl className="projection-list">
              <div>
                <dt>Peso atual (última pesagem)</dt>
                <dd>{formatNumber(stats.currentWeight, 1)} kg</dd>
              </div>
              <div>
                <dt>Peso inicial (semana 1){stats.startWeightEstimated ? ' · estimado' : ''}</dt>
                <dd>{formatNumber(stats.startWeight, 1)} kg</dd>
              </div>
              <div>
                <dt>Semanas registradas</dt>
                <dd>{stats.intervals ?? '—'}</dd>
              </div>
              <div>
                <dt>Ritmo atual</dt>
                <dd>{rateLabel(stats.rate)}</dd>
              </div>
              <div>
                <dt>Semanas para chegar a {formatNumber(profile.targetWeightKg, 0)} kg</dt>
                <dd>{weeksToTargetLabel(stats.weeksToTarget)}</dd>
              </div>
            </dl>
            <p className="panel-footnote">
              A projeção usa o ritmo médio desde a primeira semana registrada e serve como referência, não como
              garantia.
            </p>
          </>
        )}
      </section>

      <section className="progress-section" aria-labelledby="volume-title">
        <SectionTitle action={<span className="muted small">kg por semana</span>}>
          <span id="volume-title">Volume por semana</span>
        </SectionTitle>
        <div className="panel chart-panel">
          <VolumeBars weeks={weeks} currentWeek={pos.week} />
        </div>
      </section>

      <section className="progress-section" aria-labelledby="weeks-title">
        <SectionTitle action={<span className="muted small">toque para abrir</span>}>
          <span id="weeks-title">Semana a semana</span>
        </SectionTitle>
        <p className="legend-line">
          <Pill tone="accent">Completa</Pill> 5 treinos <Pill tone="outline">Encerrada</Pill> fechada antes do fim{' '}
          <Pill tone="outline">Parcial</Pill> 2 a 4 <Pill tone="danger">Perdida</Pill> 1
        </p>
        <div className="week-list">
          {weeks.map((w) => (
            <WeekSummaryCard
              key={w.week}
              week={w}
              isCurrent={!pos.planFinished && w.week === pos.week}
              expanded={openWeek === w.week}
              onToggle={() => {
                haptic(6);
                setOpenWeek((prev) => (prev === w.week ? null : w.week));
              }}
              weekSessions={sessionsByWeek.get(w.week) ?? []}
              logs={logs}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Corpo + medida
// ---------------------------------------------------------------------------

function MeasurementSheet({
  open,
  week,
  existing,
  onClose,
}: {
  open: boolean;
  week: number | null;
  existing: Measurement | null;
  onClose: () => void;
}) {
  const toast = useToast();
  // O componente é montado do zero a cada abertura (key por semana/versão), então o estado
  // inicial já vem da medida existente — sem efeito de sincronização.
  const [weightDraft, setWeightDraft] = useState(() =>
    existing?.weightKg != null ? formatKgNumber(existing.weightKg) : '',
  );
  const [waistDraft, setWaistDraft] = useState(() =>
    existing?.waistCm != null ? formatKgNumber(existing.waistCm) : '',
  );
  const [dateDraft, setDateDraft] = useState(() => existing?.date ?? todayIso());
  const [noteDraft, setNoteDraft] = useState(() => existing?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (saving || week == null) return;
    setError(null);
    const weight = weightDraft.trim() ? parseDraft(weightDraft) : null;
    const waist = waistDraft.trim() ? parseDraft(waistDraft) : null;
    if (weight == null && waist == null) {
      setError('Preencha pelo menos o peso ou a cintura.');
      return;
    }
    if (weight != null && (!Number.isFinite(weight) || weight < 30 || weight > 400)) {
      setError('Confira o peso: use um valor entre 30 e 400 kg.');
      return;
    }
    if (waist != null && (!Number.isFinite(waist) || waist < 40 || waist > 250)) {
      setError('Confira a cintura: use um valor entre 40 e 250 cm.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateDraft)) {
      setError('Escolha a data da medição.');
      return;
    }
    setSaving(true);
    const now = nowIso();
    try {
      const record: Measurement = existing
        ? {
            ...existing,
            date: dateDraft,
            weightKg: weight != null ? Math.round(weight * 10) / 10 : null,
            waistCm: waist != null ? Math.round(waist * 10) / 10 : null,
            note: noteDraft.trim().slice(0, 200),
            updatedAt: now,
            deletedAt: null,
          }
        : {
            id: newId(),
            week,
            date: dateDraft,
            weightKg: weight != null ? Math.round(weight * 10) / 10 : null,
            waistCm: waist != null ? Math.round(waist * 10) / 10 : null,
            note: noteDraft.trim().slice(0, 200),
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          };
      await putMeasurementLocal(record);
      haptic(10);
      toast(`Medida da semana ${week} salva.`, 'success');
      onClose();
    } catch {
      setError('Não foi possível salvar agora. Tente novamente.');
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!existing || saving) return;
    setSaving(true);
    try {
      const now = nowIso();
      await putMeasurementLocal({ ...existing, deletedAt: now, updatedAt: now });
      haptic(10);
      toast(`Medida da semana ${week} removida.`);
      onClose();
    } catch {
      setError('Não foi possível remover agora. Tente novamente.');
      setSaving(false);
    }
  }

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      eyebrow="Medida corporal"
      title={week != null ? `Semana ${String(week).padStart(2, '0')}` : 'Medida'}
    >
      <p className="sheet-lead">
        Anote peso e cintura uma vez por semana, de manhã e em jejum. A semana 1 vira a base dos cálculos e da
        projeção.
      </p>
      {error && (
        <p className="banner banner--error" role="alert">
          {error}
        </p>
      )}
      <div className="form-grid form-grid--2">
        <label className="field">
          <span className="field-label">Peso (kg)</span>
          <div className="field-control">
            <Scale size={18} aria-hidden="true" />
            <input
              type="text"
              inputMode="decimal"
              placeholder="Ex.: 77,4"
              value={weightDraft}
              onChange={(e) => {
                setWeightDraft(e.target.value.replace(/[^\d.,]/g, '').replace('.', ',').slice(0, 6));
                setError(null);
              }}
              autoComplete="off"
              disabled={saving}
            />
          </div>
        </label>
        <label className="field">
          <span className="field-label">Cintura (cm)</span>
          <div className="field-control">
            <Ruler size={18} aria-hidden="true" />
            <input
              type="text"
              inputMode="decimal"
              placeholder="Ex.: 86"
              value={waistDraft}
              onChange={(e) => {
                setWaistDraft(e.target.value.replace(/[^\d.,]/g, '').replace('.', ',').slice(0, 6));
                setError(null);
              }}
              autoComplete="off"
              disabled={saving}
            />
          </div>
        </label>
      </div>
      <label className="field">
        <span className="field-label">Data da medição</span>
        <div className="field-control">
          <CalendarDays size={18} aria-hidden="true" />
          <input
            type="date"
            value={dateDraft}
            max={todayIso()}
            onChange={(e) => setDateDraft(e.target.value)}
            disabled={saving}
          />
        </div>
      </label>
      <label className="field">
        <span className="field-label">Observação (opcional)</span>
        <textarea
          className="note-input"
          rows={2}
          maxLength={200}
          placeholder="Ex.: medido após viagem, roupa leve."
          value={noteDraft}
          onChange={(e) => setNoteDraft(e.target.value)}
          disabled={saving}
        />
      </label>
      <div className="sheet-footer">
        <button type="button" className="btn btn-primary btn-block" onClick={() => void handleSave()} disabled={saving}>
          {saving ? <LoaderCircle size={20} className="spin" /> : <Check size={20} strokeWidth={2.8} />}
          {existing ? 'Salvar alterações' : 'Salvar medida'}
        </button>
        {existing && (
          <button type="button" className="btn btn-ghost-danger btn-block" onClick={() => void handleDelete()} disabled={saving}>
            <Trash2 size={18} /> Remover registro desta semana
          </button>
        )}
      </div>
    </BottomSheet>
  );
}

function BodyWeekRow({
  row,
  isCurrent,
  hasMeasurement,
  onEdit,
}: {
  row: BodyRow;
  isCurrent: boolean;
  hasMeasurement: boolean;
  onEdit: () => void;
}) {
  const pdf = (v: number | null) => (v != null ? formatNumber(v, 1) : '—');
  return (
    <article className={cn('body-week', isCurrent && 'is-current')}>
      <div className="body-week-head">
        <div className="body-week-title">
          <span className="week-badge week-badge--sm">{String(row.week).padStart(2, '0')}</span>
          <div>
            <strong>
              Semana {row.week}
              {isCurrent ? <em> · atual</em> : null}
            </strong>
            <span>{row.date ? formatDateFull(row.date) : 'Sem registro'}</span>
          </div>
        </div>
        <button
          type="button"
          className={cn('btn btn-sm', hasMeasurement ? 'btn-secondary' : 'btn-outline')}
          onClick={onEdit}
          aria-label={`${hasMeasurement ? 'Editar' : 'Registrar'} medida da semana ${row.week}`}
        >
          {hasMeasurement ? <Pencil size={15} /> : <Plus size={15} />}
          {hasMeasurement ? 'Editar' : 'Registrar'}
        </button>
      </div>

      {hasMeasurement ? (
        <>
          <dl className="body-values">
            <div>
              <dt>Peso</dt>
              <dd>{row.weightKg != null ? `${formatNumber(row.weightKg, 1)} kg` : '—'}</dd>
            </div>
            <div>
              <dt>Cintura</dt>
              <dd>{row.waistCm != null ? `${formatNumber(row.waistCm, 1)} cm` : '—'}</dd>
            </div>
            <div>
              <dt>IMC</dt>
              <dd>{pdf(row.imc)}</dd>
            </div>
            <div>
              <dt>Δ peso</dt>
              <dd className={cn(row.dWeight != null && row.dWeight < 0 && 'is-good')}>
                {row.dWeight != null ? `${formatSigned(row.dWeight)} kg` : '—'}
              </dd>
            </div>
            <div>
              <dt>Δ cintura</dt>
              <dd className={cn(row.dWaist != null && row.dWaist < 0 && 'is-good')}>
                {row.dWaist != null ? `${formatSigned(row.dWaist)} cm` : '—'}
              </dd>
            </div>
          </dl>
          {row.note && <p className="body-note">“{row.note}”</p>}
        </>
      ) : (
        <p className="body-empty">Nenhuma medida registrada nesta semana.</p>
      )}
    </article>
  );
}

function CorpoTab({
  profile,
  sessions,
  measurements,
  closures,
}: {
  profile: LocalProfile;
  sessions: WorkoutSession[];
  measurements: Measurement[];
  closures: PlanClosure[];
}) {
  const pos = useMemo(() => planPosition(sessions, closures), [sessions, closures]);
  const stats: MeasurementStats = useMemo(() => measurementStats(measurements, profile), [measurements, profile]);
  const byWeek = useMemo(() => latestMeasurementsByWeek(measurements), [measurements]);
  const [editingWeek, setEditingWeek] = useState<number | null>(null);
  const editingExisting = editingWeek != null ? byWeek.get(editingWeek) ?? null : null;

  return (
    <div className="page progress-content">
      <section className="panel body-hero" aria-labelledby="body-current-title">
        <div className="body-hero-top">
          <div>
            <span className="eyebrow">PESO ATUAL</span>
            <strong id="body-current-title" className="body-big">
              {stats.currentWeight != null ? formatNumber(stats.currentWeight, 1) : '—'}
              <small> kg</small>
            </strong>
            <span className="body-when">
              {stats.currentWeek != null ? `Última pesagem · semana ${stats.currentWeek}` : 'Nenhuma pesagem registrada'}
            </span>
          </div>
          <div className="body-side">
            <Pill tone={stats.weeksToTarget === 'achieved' ? 'accent' : 'outline'}>
              <Target size={13} /> Meta {formatNumber(profile.targetWeightKg, 0)} kg
            </Pill>
            {stats.totalLoss != null && (
              <span className={cn('body-loss', stats.totalLoss > 0 ? 'is-good' : '')}>
                {formatSigned(-stats.totalLoss)} kg
                <small>desde a semana 1</small>
              </span>
            )}
          </div>
        </div>

        <div className="stat-grid stat-grid--2">
          <div>
            <span>Peso inicial (semana 1)</span>
            <strong>
              {formatNumber(stats.startWeight, 1)} kg
              {stats.startWeightEstimated && <small> · perfil</small>}
            </strong>
          </div>
          <div>
            <span>Ritmo atual</span>
            <strong>{stats.rate != null ? rateLabel(stats.rate).replace(' kg/semana', ' kg/sem') : '—'}</strong>
          </div>
          <div>
            <span>Projeção para a semana 12</span>
            <strong>{stats.projectedWeek12 != null ? `${formatNumber(stats.projectedWeek12, 1)} kg` : '—'}</strong>
          </div>
          <div>
            <span>Semanas para a meta</span>
            <strong>{weeksToTargetLabel(stats.weeksToTarget)}</strong>
          </div>
        </div>
      </section>

      <section className="progress-section" aria-labelledby="weight-chart-title">
        <SectionTitle action={<span className="muted small">kg por semana</span>}>
          <span id="weight-chart-title">Evolução do peso</span>
        </SectionTitle>
        <div className="panel chart-panel">
          <WeightLine
            rows={stats.rows}
            targetWeight={profile.targetWeightKg}
            projectedWeek12={stats.projectedWeek12}
            currentWeek={pos.week}
          />
          <div className="chart-legend">
            <span>
              <i className="legend-dot legend-dot--accent" /> Peso registrado
            </span>
            <span>
              <i className="legend-swatch legend-swatch--dashed" /> Projeção
            </span>
            <span>
              <i className="legend-swatch legend-swatch--white" /> Meta
            </span>
          </div>
        </div>
      </section>

      <button
        type="button"
        className="btn btn-primary btn-block body-add-btn"
        onClick={() => {
          haptic(8);
          setEditingWeek(pos.week);
        }}
      >
        <Plus size={20} /> Registrar medida da semana {pos.week}
      </button>
      <p className="body-tip">
        Pese em jejum, de manhã, 3 a 4 vezes por semana e use a média. Meça a cintura na altura do umbigo, sem forçar.
      </p>

      <section className="progress-section" aria-labelledby="body-weeks-title">
        <SectionTitle action={<span className="muted small">12 semanas</span>}>
          <span id="body-weeks-title">Medidas por semana</span>
        </SectionTitle>
        <div className="body-week-list">
          {stats.rows.map((row) => (
            <BodyWeekRow
              key={row.week}
              row={row}
              isCurrent={!pos.planFinished && row.week === pos.week}
              hasMeasurement={row.measurement != null}
              onEdit={() => {
                haptic(8);
                setEditingWeek(row.week);
              }}
            />
          ))}
        </div>
      </section>

      {editingWeek != null && (
        <MeasurementSheet
          key={`${editingWeek}:${editingExisting?.updatedAt ?? 'nova'}`}
          open
          week={editingWeek}
          existing={editingExisting}
          onClose={() => setEditingWeek(null)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Plano
// ---------------------------------------------------------------------------

const PHASES: Array<{ label: string; range: string; weeks: number[]; representative: number }> = [
  { label: 'Base', range: 'Semanas 1–2', weeks: [1, 2], representative: 1 },
  { label: 'Volume completo', range: 'Semanas 3–6', weeks: [3, 4, 5, 6], representative: 3 },
  { label: 'Deload', range: 'Semana 7', weeks: [7], representative: 7 },
  { label: 'Apertar', range: 'Semanas 8–12', weeks: [8, 9, 10, 11, 12], representative: 8 },
];

function PlanoTab({ sessions, closures }: { sessions: WorkoutSession[]; closures: PlanClosure[] }) {
  const pos = useMemo(() => planPosition(sessions, closures), [sessions, closures]);
  const week = pos.week;
  const currentPhase = phaseForWeek(week);
  const [openWorkout, setOpenWorkout] = useState<number | null>(pos.workoutNumber);

  const rules: Array<{ label: string; text: string; icon: React.ReactNode }> = [
    { label: 'Progressão de carga', text: PLAN_NOTES.progression, icon: <TrendingUp size={17} /> },
    { label: 'Ordem e dias', text: PLAN_NOTES.order, icon: <ListChecks size={17} /> },
    { label: 'Aquecimento', text: PLAN_NOTES.warmup, icon: <Flame size={17} /> },
    { label: 'Descanso entre séries', text: PLAN_NOTES.rest, icon: <Clock size={17} /> },
    { label: 'Esforço (RIR)', text: PLAN_NOTES.failure, icon: <Info size={17} /> },
    { label: 'Noite curta de sono', text: PLAN_NOTES.sleep, icon: <Moon size={17} /> },
    { label: 'Superséries', text: PLAN_NOTES.superset, icon: <Repeat2 size={17} /> },
  ];

  return (
    <div className="page progress-content">
      <section className="panel phase-current" aria-labelledby="phase-now-title">
        <div className="panel-head">
          <div>
            <span className="eyebrow">FASE ATUAL · SEMANA {String(week).padStart(2, '0')}</span>
            <h2 id="phase-now-title">{currentPhase.label}</h2>
          </div>
          <Pill tone="accent">{currentPhase.rir}</Pill>
        </div>
        <p className="phase-note">{currentPhase.note}</p>
        <p className="panel-footnote">
          {pos.planFinished
            ? 'Plano concluído: o app segue em ciclos de 5 treinos, mantendo a progressão.'
            : `Próximo treino: ${ordinal(pos.workoutNumber)} · ${workoutByNumber(pos.workoutNumber).title}. Sem dia fixo — cumpra os 5 na ordem. Se a semana acabar antes disso, use “Encerrar semana” na tela inicial para avançar mantendo o que já fez.`}
        </p>
      </section>

      <section className="progress-section" aria-labelledby="phases-title">
        <SectionTitle>
          <span id="phases-title">Fases das 12 semanas</span>
        </SectionTitle>
        <div className="phase-grid">
          {PHASES.map((phase) => {
            const info = phaseForWeek(phase.representative);
            const active = !pos.planFinished && phase.weeks.includes(week);
            const setsRule =
              info.key === 'base'
                ? 'No máximo 2 séries por exercício'
                : info.key === 'deload'
                  ? 'Metade das séries (para cima), mesma carga'
                  : 'Todas as séries da tabela';
            return (
              <article key={phase.label} className={cn('phase-card', active && 'is-current')}>
                <div className="phase-card-head">
                  <span className="phase-range">{phase.range}</span>
                  {active && <span className="phase-now">Agora</span>}
                </div>
                <strong>{phase.label}</strong>
                <span className="phase-rir">{info.rir}</span>
                <p>{setsRule}.</p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="progress-section" aria-labelledby="plan-b-title">
        <SectionTitle>
          <span id="plan-b-title">Plano B · 30 minutos</span>
        </SectionTitle>
        <div className="panel planb-panel">
          <div className="planb-panel-icon" aria-hidden="true">
            <Timer size={22} />
          </div>
          <div>
            <p>{PLAN_NOTES.planB}</p>
            <p className="panel-footnote">
              O Plano B conta como o treino do dia e avança o ciclo normalmente. Ele pode ser escolhido ao começar um
              treino ou antes da primeira série, pelo botão “Máquina ocupada”.
            </p>
          </div>
        </div>
      </section>

      <section className="progress-section" aria-labelledby="workouts-title">
        <SectionTitle action={<span className="muted small">toque para abrir</span>}>
          <span id="workouts-title">Os 5 treinos</span>
        </SectionTitle>
        <div className="plan-workout-list">
          {WORKOUTS.map((w) => {
            const isNext = !pos.planFinished && w.number === pos.workoutNumber;
            const open = openWorkout === w.number;
            const bodyId = `plan-workout-${w.number}`;
            const setsTotal = w.items.reduce((sum, item) => sum + effectiveSets(item.sets, week), 0);
            return (
              <article key={w.number} className={cn('plan-workout', open && 'is-expanded', isNext && 'is-next')}>
                <button
                  type="button"
                  className="plan-workout-head"
                  onClick={() => {
                    haptic(6);
                    setOpenWorkout((prev) => (prev === w.number ? null : w.number));
                  }}
                  aria-expanded={open}
                  aria-controls={bodyId}
                >
                  <span className="workout-index" aria-hidden="true">
                    {String(w.number).padStart(2, '0')}
                  </span>
                  <span className="plan-workout-title">
                    <strong>{w.title}</strong>
                    <span>
                      {w.focus} · {w.items.length} exercícios · {setsLabel(setsTotal)} nesta fase
                    </span>
                  </span>
                  <span className="plan-workout-side">
                    {isNext && <Pill tone="accent">Próximo</Pill>}
                    <MorphIcon name={open ? 'chevronUp' : 'chevronDown'} size={19} />
                  </span>
                </button>
                <AnimatePresence initial={false}>
                  {open && (
                    <motion.div
                      id={bodyId}
                      className="plan-workout-body-wrap"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.26, ease: [0.2, 0, 0, 1] }}
                    >
                      <div className="plan-workout-body">
                        <ol className="plan-exercise-list">
                          {w.items.map((item, index) => {
                            const def = exerciseById(item.exerciseId);
                            const todaySets = effectiveSets(item.sets, week);
                            return (
                              <li key={item.exerciseId}>
                                <span className="plan-ex-num">{index + 1}</span>
                                <ExerciseImage
                                  exerciseId={item.exerciseId}
                                  className="plan-ex-thumb"
                                  alt=""
                                  variant="ref"
                                />
                                <div className="plan-ex-text">
                                  <strong>{def.name}</strong>
                                  <span>
                                    Hoje: {setsLabel(todaySets)} × {item.low}–{item.high} reps
                                    {todaySets !== item.sets ? ` · tabela completa: ${setsLabel(item.sets)}` : ''}
                                  </span>
                                </div>
                              </li>
                            );
                          })}
                        </ol>
                        <div className="plan-b-mini">
                          <span className="eyebrow">PLANO B DESTE TREINO</span>
                          <div className="plan-b-chips">
                            {w.planB.map((item) => (
                              <span key={item.exerciseId} className="plan-b-chip">
                                {exerciseById(item.exerciseId).name} · {setsLabel(effectiveSets(item.sets, week))}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </article>
            );
          })}
        </div>
      </section>

      <section className="progress-section" aria-labelledby="rules-title">
        <SectionTitle>
          <span id="rules-title">Regras do plano</span>
        </SectionTitle>
        <div className="panel rules-panel">
          {rules.map((rule) => (
            <div key={rule.label} className="rule-row">
              <span className="rule-icon" aria-hidden="true">
                {rule.icon}
              </span>
              <div>
                <strong>{rule.label}</strong>
                <p>{rule.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tela de progresso
// ---------------------------------------------------------------------------

export function ProgressScreen({
  profile,
  sessions,
  logs,
  measurements,
  closures = [],
  tab,
  onTabChange,
}: {
  profile: LocalProfile;
  sessions: WorkoutSession[];
  logs: SetLog[];
  measurements: Measurement[];
  closures?: PlanClosure[];
  tab: ProgressTab;
  onTabChange: (tab: ProgressTab) => void;
}) {
  const reduce = useReducedMotion();

  return (
    <div className="progress-page">
      <div className="progress-fixed">
        <header className="top-bar">
          <div>
            <span className="eyebrow">PAINEL</span>
            <h1>Progresso</h1>
          </div>
          <SyncBadge />
        </header>
        <div className="segmented" role="tablist" aria-label="Seções do progresso">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`progress-tab-${t.id}`}
                aria-selected={active}
                aria-controls="progress-panel"
                className={cn('segmented-btn', active && 'is-active')}
                onClick={() => {
                  if (!active) {
                    haptic(6);
                    onTabChange(t.id);
                  }
                }}
              >
                {active && (
                  <motion.span
                    layoutId="progress-tab-pill"
                    className="segmented-pill"
                    transition={reduce ? { duration: 0 } : { type: 'spring', bounce: 0, duration: 0.32 }}
                  />
                )}
                <span className="segmented-label">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="progress-body" id="progress-panel" role="tabpanel" aria-labelledby={`progress-tab-${tab}`}>
        <RubberScroll resetKey={tab} ariaLabel={`Progresso · ${TABS.find((t) => t.id === tab)?.label}`}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={tab}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.2, 0, 0, 1] }}
            >
              {tab === 'resumo' && (
                <ResumoTab
                  profile={profile}
                  sessions={sessions}
                  logs={logs}
                  measurements={measurements}
                  closures={closures}
                  onGoBody={() => onTabChange('corpo')}
                />
              )}
              {tab === 'corpo' && (
                <CorpoTab profile={profile} sessions={sessions} measurements={measurements} closures={closures} />
              )}
              {tab === 'plano' && <PlanoTab sessions={sessions} closures={closures} />}
            </motion.div>
          </AnimatePresence>
        </RubberScroll>
      </div>
    </div>
  );
}
