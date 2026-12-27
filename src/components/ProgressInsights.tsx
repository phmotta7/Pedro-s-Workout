'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { consistencyCalendar } from '@/lib/consistency';
import { cn, formatDateShort, formatInt, formatNumber } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import {
  MUSCLE_GROUPS,
  muscleBalance,
  type MuscleBalanceRow,
  type MuscleId,
} from '@/lib/muscles';
import type { PlanClosure, SetLog, WorkoutSession } from '@/lib/types';
import { SectionTitle } from './ui';

// ---------------------------------------------------------------------------
// Mapa muscular (frente e costas)
// ---------------------------------------------------------------------------

const BASE_FILL = 'rgba(255,255,255,0.06)';
const REGION_OFF = 'rgba(255,255,255,0.11)';

/** Cor de um grupo conforme a fração feita no ciclo: apagado → laranja forte. */
function muscleFill(row: MuscleBalanceRow | undefined): string {
  if (!row || row.setsDone <= 0 || row.setsPlanned <= 0) return REGION_OFF;
  const t = Math.max(0, Math.min(1, row.ratio));
  const alpha = 0.36 + 0.64 * t;
  return `rgba(255,144,0,${alpha.toFixed(2)})`;
}

function BodyBase({ view }: { view: 'front' | 'back' }) {
  const limb = { fill: 'none', stroke: BASE_FILL, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <g>
      {/* cabeça e pescoço */}
      <ellipse cx="60" cy="17" rx="10.5" ry="12.5" fill={BASE_FILL} />
      {view === 'front' ? (
        <path d="M53 27 h14 v10 h-14 z" fill={BASE_FILL} />
      ) : (
        <path d="M53 27 h14 v10 h-14 z" fill="rgba(255,255,255,0.045)" />
      )}
      {/* tronco */}
      <path
        d="M37 41 Q60 33 83 41 L79 62 Q76 79 74 95 L80 112 Q84 124 77 129 L60 136 L43 129 Q36 124 40 112 L46 95 Q44 79 41 62 Z"
        fill={BASE_FILL}
      />
      {/* braços */}
      <path d="M38 46 Q32 58 28 73" {...limb} strokeWidth="12" />
      <path d="M82 46 Q88 58 92 73" {...limb} strokeWidth="12" />
      <path d="M28 73 L22 102" {...limb} strokeWidth="10" />
      <path d="M92 73 L98 102" {...limb} strokeWidth="10" />
      <circle cx="21.5" cy="107" r="4.2" fill={BASE_FILL} />
      <circle cx="98.5" cy="107" r="4.2" fill={BASE_FILL} />
      {/* pernas */}
      <path d="M49 130 Q46 148 50 166" {...limb} strokeWidth="17" />
      <path d="M71 130 Q74 148 70 166" {...limb} strokeWidth="17" />
      <path d="M50 166 L52 204" {...limb} strokeWidth="13" />
      <path d="M70 166 L68 204" {...limb} strokeWidth="13" />
      <ellipse cx="52" cy="208.5" rx="8.5" ry="4.2" fill={BASE_FILL} />
      <ellipse cx="68" cy="208.5" rx="8.5" ry="4.2" fill={BASE_FILL} />
    </g>
  );
}

function MuscleBody({
  view,
  colors,
  selected,
  onSelect,
}: {
  view: 'front' | 'back';
  colors: Record<MuscleId, string>;
  selected: MuscleId | null;
  onSelect: (id: MuscleId) => void;
}) {
  const solid = (id: MuscleId) => ({
    className: cn('muscle-region', selected === id ? 'is-selected' : ''),
    fill: colors[id],
    onClick: () => onSelect(id),
  });
  const line = (id: MuscleId) => ({
    className: cn('muscle-region', selected === id ? 'is-selected' : ''),
    fill: 'none',
    stroke: colors[id],
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    onClick: () => onSelect(id),
  });

  return (
    <svg
      className={cn('muscle-svg', selected && 'has-selection')}
      viewBox="0 0 120 216"
      aria-hidden="true"
      focusable="false"
    >
      <BodyBase view={view} />
      {view === 'front' ? (
        <g>
          {/* ombros */}
          <circle cx="37.5" cy="47" r="6.6" {...solid('ombros')} />
          <circle cx="82.5" cy="47" r="6.6" {...solid('ombros')} />
          {/* peito */}
          <path d="M43 52 Q50 48 57.5 51 L57.5 65 Q50 69 43.5 65 Q41 58 43 52 Z" {...solid('peito')} />
          <path d="M77 52 Q70 48 62.5 51 L62.5 65 Q70 69 76.5 65 Q79 58 77 52 Z" {...solid('peito')} />
          {/* bíceps */}
          <path d="M35 58 Q33 66 29.5 75" {...line('biceps')} strokeWidth="6.5" />
          <path d="M85 58 Q87 66 90.5 75" {...line('biceps')} strokeWidth="6.5" />
          {/* abdômen */}
          {[72, 81.9, 91.8].map((y) => (
            <g key={y}>
              <rect x="50.8" y={y} width="8.4" height="8.1" rx="2.6" {...solid('abdomen')} />
              <rect x="60.8" y={y} width="8.4" height="8.1" rx="2.6" {...solid('abdomen')} />
            </g>
          ))}
          {/* quadríceps */}
          <path d="M50 133 Q47 142 48.5 154 L50 165" {...line('quadriceps')} strokeWidth="10" />
          <path d="M70 133 Q73 142 71.5 154 L70 165" {...line('quadriceps')} strokeWidth="10" />
        </g>
      ) : (
        <g>
          {/* ombros (parte de trás) */}
          <circle cx="37.5" cy="47" r="6.2" {...solid('ombros')} />
          <circle cx="82.5" cy="47" r="6.2" {...solid('ombros')} />
          {/* tríceps */}
          <path d="M35.5 56 Q32 65 28.5 75" {...line('triceps')} strokeWidth="6.5" />
          <path d="M84.5 56 Q88 65 91.5 75" {...line('triceps')} strokeWidth="6.5" />
          {/* costas */}
          <path d="M44.5 50 Q51 47 58.8 50 L58.8 86 Q52 89 47 83 Q42.5 66 44.5 50 Z" {...solid('costas')} />
          <path d="M75.5 50 Q69 47 61.2 50 L61.2 86 Q68 89 73 83 Q77.5 66 75.5 50 Z" {...solid('costas')} />
          {/* lombar */}
          <path d="M51 90 Q60 87 69 90 L68 107 Q60 111 52 107 Z" {...solid('lombar')} />
          {/* glúteos */}
          <path d="M43 113 Q52 111 58.6 117 L58.6 128 Q50 133 43.8 127 Q40.5 120 43 113 Z" {...solid('gluteos')} />
          <path d="M77 113 Q68 111 61.4 117 L61.4 128 Q70 133 76.2 127 Q79.5 120 77 113 Z" {...solid('gluteos')} />
          {/* posterior de coxa */}
          <path d="M50 135 Q47 145 49.5 160" {...line('posterior')} strokeWidth="10" />
          <path d="M70 135 Q73 145 70.5 160" {...line('posterior')} strokeWidth="10" />
          {/* panturrilha */}
          <path d="M49.5 171 Q46.5 180 51 193" {...line('panturrilha')} strokeWidth="9.5" />
          <path d="M70.5 171 Q73.5 180 69 193" {...line('panturrilha')} strokeWidth="9.5" />
        </g>
      )}
    </svg>
  );
}

export function MuscleMapSection({
  sessions,
  logs,
  week,
  closures = [],
}: {
  sessions: WorkoutSession[];
  logs: SetLog[];
  week: number;
  closures?: PlanClosure[];
}) {
  const rows = useMemo(() => muscleBalance(sessions, logs, week, closures), [sessions, logs, week, closures]);
  const [selected, setSelected] = useState<MuscleId | null>(null);

  const byId = useMemo(() => {
    const map = {} as Record<MuscleId, MuscleBalanceRow>;
    for (const row of rows) map[row.id] = row;
    return map;
  }, [rows]);

  const colors = useMemo(() => {
    const map = {} as Record<MuscleId, string>;
    for (const group of MUSCLE_GROUPS) map[group.id] = muscleFill(byId[group.id]);
    return map;
  }, [byId]);

  const totalDone = rows.reduce((sum, r) => sum + r.setsDone, 0);
  const totalPlanned = rows.reduce((sum, r) => sum + r.setsPlanned, 0);
  const trainedGroups = rows.filter((r) => r.setsDone > 0 && r.setsPlanned > 0).length;
  const plannedGroups = rows.filter((r) => r.setsPlanned > 0).length;
  const pct = totalPlanned > 0 ? Math.min(1, totalDone / totalPlanned) : 0;

  function toggle(id: MuscleId) {
    haptic(6);
    setSelected((prev) => (prev === id ? null : id));
  }

  return (
    <section className="progress-section" aria-labelledby="muscle-title">
      <SectionTitle action={<span className="muted small">ciclo atual · semana {week}</span>}>
        <span id="muscle-title">Mapa muscular</span>
      </SectionTitle>
      <div className="panel muscle-panel">
        <div className="muscle-top">
          <div
            className="muscle-figures"
            role="img"
            aria-label={`Mapa corporal de frente e de costas: ${trainedGroups} de ${plannedGroups} grupos musculares já treinados neste ciclo`}
          >
            <div className="muscle-figure">
              <MuscleBody view="front" colors={colors} selected={selected} onSelect={toggle} />
              <span>Frente</span>
            </div>
            <div className="muscle-figure">
              <MuscleBody view="back" colors={colors} selected={selected} onSelect={toggle} />
              <span>Costas</span>
            </div>
          </div>

          <div className="muscle-summary">
            <span className="eyebrow">SÉRIES EQUIV. NO CICLO</span>
            <strong className="muscle-total">
              {formatNumber(totalDone, 1)}
              <small> / {formatNumber(totalPlanned, 1)}</small>
            </strong>
            <div
              className="muscle-meter"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={Math.round(totalPlanned)}
              aria-valuenow={Math.round(totalDone)}
              aria-label="Séries equivalentes feitas no ciclo atual"
            >
              <span style={{ width: `${(pct * 100).toFixed(1)}%` }} />
            </div>
            <p className="muscle-summary-note">
              {trainedGroups} de {plannedGroups} grupos já treinados. Cada músculo auxiliar conta meio ponto.
            </p>
          </div>
        </div>

        <div className="muscle-scale" aria-hidden="true">
          <span>menos</span>
          <i style={{ background: REGION_OFF }} />
          <i style={{ background: 'rgba(255,144,0,0.4)' }} />
          <i style={{ background: 'rgba(255,144,0,0.72)' }} />
          <i style={{ background: '#FF9000' }} />
          <span>mais</span>
          <em>fração feita no ciclo</em>
        </div>

        <ul className="muscle-list">
          {rows.map((row) => {
            const active = selected === row.id;
            const pctRow = Math.max(0, Math.min(100, row.ratio * 100));
            return (
              <li key={row.id}>
                <button
                  type="button"
                  className={cn('muscle-row', active && 'is-active')}
                  aria-pressed={active}
                  aria-label={`${row.label}: ${formatNumber(row.setsDone, 1)} de ${formatNumber(row.setsPlanned, 1)} séries equivalentes feitas no ciclo; ${formatInt(row.volumeKg)} kg de volume`}
                  onClick={() => toggle(row.id)}
                >
                  <span className="muscle-row-top">
                    <strong>{row.label}</strong>
                    <span className="muscle-row-sets">
                      {formatNumber(row.setsDone, 1)} / {formatNumber(row.setsPlanned, 1)} séries
                    </span>
                  </span>
                  <span className="muscle-row-bar" aria-hidden="true">
                    <span style={{ width: `${pctRow.toFixed(1)}%` }} />
                  </span>
                  {active && (
                    <span className="muscle-row-extra">
                      {row.volumeKg > 0
                        ? `${formatInt(row.volumeKg)} kg de volume neste ciclo`
                        : 'Nenhuma série registrada neste grupo ainda.'}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Calendário de constância
// ---------------------------------------------------------------------------

const WEEKDAY_LABELS = ['Seg', '', 'Qua', '', 'Sex', '', ''];

export function ConsistencySection({ sessions }: { sessions: WorkoutSession[] }) {
  const calendar = useMemo(() => consistencyCalendar(sessions), [sessions]);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Abre já na semana atual (à direita), deixando as semanas antigas para a esquerda.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [calendar.weeks.length]);

  return (
    <section className="progress-section" aria-labelledby="consistency-title">
      <SectionTitle action={<span className="muted small">últimas 52 semanas</span>}>
        <span id="consistency-title">Constância</span>
      </SectionTitle>
      <div className="panel heat-panel">
        <div className="heat-stats">
          <div>
            <strong>{calendar.yearTotal}</strong>
            <span>treinos em {calendar.year}</span>
          </div>
          <div>
            <strong>{calendar.activeDays}</strong>
            <span>dias ativos</span>
          </div>
          <div>
            <strong>{calendar.bestWeek}</strong>
            <span>melhor semana</span>
          </div>
        </div>

        <div
          className="heat-wrap"
          role="img"
          aria-label={`Calendário de constância: ${calendar.total} treinos em ${calendar.activeDays} dias ativos nas últimas 52 semanas e nesta semana.`}
        >
          <div className="heat-weekdays" aria-hidden="true">
            {WEEKDAY_LABELS.map((label, i) => (
              <span key={i}>{label}</span>
            ))}
          </div>
          <div className="heat-scroll" ref={scrollRef}>
            <div className="heat-inner">
              <div className="heat-months" aria-hidden="true">
                {calendar.months.map((m) => (
                  <span key={`${m.weekIndex}-${m.label}`} style={{ gridColumnStart: m.weekIndex + 1 }}>
                    {m.label}
                  </span>
                ))}
              </div>
              <div className="heat-grid">
                {calendar.weeks.map((week, wi) => (
                  <div className="heat-week" key={wi}>
                    {week.days.map((day, di) =>
                      day ? (
                        <span
                          key={di}
                          className={cn('heat-cell', `heat-cell--${day.level}`, day.isToday && 'is-today')}
                          title={day.count > 0 ? `${formatDateShort(day.iso)} · ${day.count} treino${day.count > 1 ? 's' : ''}` : undefined}
                        />
                      ) : (
                        <span key={di} className="heat-cell heat-cell--none" />
                      ),
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="heat-foot">
          <span className="heat-legend" aria-hidden="true">
            menos
            {[0, 1, 2, 3].map((level) => (
              <i key={level} className={`heat-swatch heat-cell--${level}`} />
            ))}
            mais
          </span>
          <p className="heat-note">
            Um quadradinho por dia; cada coluna é uma semana de segunda a domingo. Deslize para o lado para ver as
            semanas anteriores.
          </p>
        </div>
      </div>
    </section>
  );
}
