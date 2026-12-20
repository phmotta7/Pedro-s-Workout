'use client';

import { formatInt, formatNumber } from '@/lib/format';
import type { BodyRow, WeekSummary } from '@/lib/progression';

function niceMax(value: number): number {
  if (value <= 0) return 1;
  const exp = Math.floor(Math.log10(value));
  const base = 10 ** exp;
  const fraction = value / base;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return nice * base;
}

/** Barras de volume por semana (12 semanas). */
export function VolumeBars({ weeks, currentWeek }: { weeks: WeekSummary[]; currentWeek: number }) {
  const total = weeks.reduce((sum, w) => sum + w.volume, 0);
  if (total <= 0) {
    return (
      <div className="chart-empty">
        <span>O gráfico de volume aparece depois do primeiro treino concluído.</span>
      </div>
    );
  }

  const W = 340;
  const H = 150;
  const left = 38;
  const right = 6;
  const top = 14;
  const bottom = 22;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const max = niceMax(Math.max(...weeks.map((w) => w.volume)));
  const gap = 4;
  const barW = (plotW - gap * (weeks.length - 1)) / weeks.length;
  const baseY = top + plotH;
  const ticks = [0, 0.5, 1];

  return (
    <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Volume total por semana, em quilogramas">
      {ticks.map((t) => {
        const y = baseY - t * plotH;
        return (
          <g key={t}>
            <line x1={left} x2={W - right} y1={y} y2={y} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
            <text x={left - 6} y={y + 3} textAnchor="end" fontSize="9" fill="rgba(255,255,255,0.45)">
              {t === 0 ? '0' : formatInt(max * t)}
            </text>
          </g>
        );
      })}
      {weeks.map((w, i) => {
        const x = left + i * (barW + gap);
        const h = w.volume > 0 ? Math.max(3, (w.volume / max) * plotH) : 2;
        const y = baseY - h;
        const isCurrent = w.week === currentWeek;
        return (
          <g key={w.week} className="chart-bar">
            <rect
              x={x}
              y={y}
              width={barW}
              height={h}
              rx={Math.min(5, barW / 2)}
              fill={w.volume > 0 ? (isCurrent ? '#FFB24D' : '#FF9000') : 'rgba(255,255,255,0.12)'}
              style={{ animationDelay: `${i * 35}ms` }}
            />
            <title>{`Semana ${w.week}: ${formatInt(w.volume)} kg`}</title>
            <text
              x={x + barW / 2}
              y={H - 7}
              textAnchor="middle"
              fontSize="9"
              fill={isCurrent ? '#FFFFFF' : 'rgba(255,255,255,0.45)'}
              fontWeight={isCurrent ? 700 : 400}
            >
              {w.week}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Linha de peso por semana com meta e projeção até a semana 12. */
export function WeightLine({
  rows,
  targetWeight,
  projectedWeek12,
  currentWeek,
}: {
  rows: BodyRow[];
  targetWeight: number;
  projectedWeek12: number | null;
  currentWeek: number;
}) {
  const actual = rows.filter((r) => r.weightKg != null) as Array<BodyRow & { weightKg: number }>;
  if (actual.length === 0) {
    return (
      <div className="chart-empty">
        <span>Registre seu peso em uma semana para ver a evolução e a projeção.</span>
      </div>
    );
  }

  const W = 340;
  const H = 176;
  const left = 36;
  const right = 12;
  const top = 18;
  const bottom = 24;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const baseY = top + plotH;

  const values = [...actual.map((a) => a.weightKg), targetWeight];
  if (projectedWeek12 != null) values.push(projectedWeek12);
  let minY = Math.floor(Math.min(...values) - 1);
  let maxY = Math.ceil(Math.max(...values) + 1);
  if (maxY - minY < 4) {
    maxY += 2;
    minY -= 2;
  }

  const xFor = (week: number) => left + ((week - 1) / 11) * plotW;
  const yFor = (weight: number) => top + ((maxY - weight) / (maxY - minY)) * plotH;

  const points = actual.map((r) => ({ week: r.week, weight: r.weightKg, x: xFor(r.week), y: yFor(r.weightKg) }));
  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    points.length > 1
      ? `${linePath} L${points[points.length - 1].x.toFixed(1)},${baseY} L${points[0].x.toFixed(1)},${baseY} Z`
      : '';
  const latest = points[points.length - 1];
  const targetY = yFor(targetWeight);
  const projection =
    projectedWeek12 != null && latest.week < 12
      ? { x: xFor(12), y: yFor(projectedWeek12), weight: projectedWeek12 }
      : null;

  const yTicks = [minY, (minY + maxY) / 2, maxY];
  const xTicks = [1, 4, 7, 10, 12];

  return (
    <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Peso por semana com meta e projeção">
      <defs>
        <linearGradient id="weight-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FF9000" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FF9000" stopOpacity="0" />
        </linearGradient>
      </defs>

      {yTicks.map((t) => {
        const y = yFor(t);
        return (
          <g key={t}>
            <line x1={left} x2={W - right} y1={y} y2={y} stroke="rgba(255,255,255,0.07)" strokeWidth="1" />
            <text x={left - 6} y={y + 3} textAnchor="end" fontSize="9" fill="rgba(255,255,255,0.45)">
              {formatNumber(t, 0)}
            </text>
          </g>
        );
      })}

      {/* Meta */}
      <line x1={left} x2={W - right} y1={targetY} y2={targetY} stroke="rgba(255,255,255,0.35)" strokeWidth="1" strokeDasharray="3 4" />
      <text x={W - right} y={targetY - 5} textAnchor="end" fontSize="9" fill="rgba(255,255,255,0.6)">
        Meta {formatNumber(targetWeight, 0)} kg
      </text>

      {areaPath && <path d={areaPath} fill="url(#weight-area)" />}
      {points.length > 1 && (
        <path d={linePath} fill="none" stroke="#FF9000" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      )}

      {projection && (
        <>
          <line
            x1={latest.x}
            y1={latest.y}
            x2={projection.x}
            y2={projection.y}
            stroke="#FF9000"
            strokeWidth="1.8"
            strokeDasharray="4 4"
            strokeLinecap="round"
            opacity="0.75"
          />
          <circle cx={projection.x} cy={projection.y} r="4.5" fill="#111111" stroke="#FF9000" strokeWidth="2" />
          <text
            x={projection.x - 6}
            y={projection.y - 8}
            textAnchor="end"
            fontSize="9.5"
            fontWeight="700"
            fill="#FF9000"
          >
            {formatNumber(projection.weight, 1)}
          </text>
        </>
      )}

      {points.map((p) => (
        <g key={p.week}>
          <circle
            cx={p.x}
            cy={p.y}
            r={p.week === latest.week ? 5 : 3.5}
            fill={p.week === currentWeek ? '#FFFFFF' : '#FF9000'}
            stroke="#111111"
            strokeWidth="1.5"
          />
          <title>{`Semana ${p.week}: ${formatNumber(p.weight, 1)} kg`}</title>
        </g>
      ))}

      {actual.length === 1 && (
        <text x={latest.x + 8} y={latest.y + 4} fontSize="9.5" fill="#FFFFFF" fontWeight="700">
          {formatNumber(latest.weight, 1)} kg
        </text>
      )}

      {xTicks.map((w) => (
        <text
          key={w}
          x={xFor(w)}
          y={H - 7}
          textAnchor="middle"
          fontSize="9"
          fill={w === currentWeek ? '#FFFFFF' : 'rgba(255,255,255,0.45)'}
          fontWeight={w === currentWeek ? 700 : 400}
        >
          {w}
        </text>
      ))}
    </svg>
  );
}
