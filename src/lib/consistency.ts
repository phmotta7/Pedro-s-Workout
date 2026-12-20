/**
 * Calendário de constância: dias treinados nas últimas 52 semanas + a semana atual,
 * em colunas de semana (segunda a domingo). Módulo puro para ser testado em Node.
 */
import { toIsoDate } from './format';
import { completedSessions } from './progression';
import type { WorkoutSession } from './types';

export type HeatLevel = 0 | 1 | 2 | 3;

export interface HeatDay {
  /** Data local YYYY-MM-DD. */
  iso: string;
  count: number;
  level: HeatLevel;
  isToday: boolean;
}

export interface HeatWeek {
  /** Segunda a domingo; null para os dias depois de hoje. */
  days: Array<HeatDay | null>;
}

export interface ConsistencyCalendar {
  weeks: HeatWeek[];
  /** Rótulos de mês posicionados pela coluna da semana. */
  months: Array<{ weekIndex: number; label: string }>;
  /** Treinos concluídos no período (52 semanas + semana atual). */
  total: number;
  /** Dias com pelo menos um treino no período. */
  activeDays: number;
  /** Treinos concluídos no ano civil atual. */
  yearTotal: number;
  /** Maior número de treinos em uma única semana (segunda a domingo). */
  bestWeek: number;
  year: number;
}

/** Quantas semanas completas antes da atual (total de colunas = HEAT_WEEKS + 1). */
export const HEAT_WEEKS = 52;

const MONTH_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function levelFor(count: number): HeatLevel {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count === 2) return 2;
  return 3;
}

export function consistencyCalendar(sessions: WorkoutSession[], today: Date = new Date()): ConsistencyCalendar {
  const todayStart = startOfDay(today);
  const year = todayStart.getFullYear();

  const countByDay = new Map<string, number>();
  for (const session of completedSessions(sessions)) {
    const when = session.completedAt ?? session.updatedAt;
    if (!when) continue;
    const date = new Date(when);
    if (Number.isNaN(date.getTime())) continue;
    const key = toIsoDate(date);
    countByDay.set(key, (countByDay.get(key) ?? 0) + 1);
  }

  // Segunda-feira da semana atual (getDay: domingo = 0).
  const todayOffset = (todayStart.getDay() + 6) % 7;
  const firstMonday = addDays(todayStart, -(HEAT_WEEKS * 7 + todayOffset));

  const weeks: HeatWeek[] = [];
  const months: ConsistencyCalendar['months'] = [];
  let total = 0;
  let activeDays = 0;
  let yearTotal = 0;
  let bestWeek = 0;
  let lastMonth = -1;

  for (let w = 0; w <= HEAT_WEEKS; w++) {
    const monday = addDays(firstMonday, w * 7);
    const month = monday.getMonth();
    if (month !== lastMonth) {
      months.push({ weekIndex: w, label: MONTH_SHORT[month] });
      lastMonth = month;
    }

    const days: Array<HeatDay | null> = [];
    let weekTotal = 0;
    for (let d = 0; d < 7; d++) {
      const date = addDays(firstMonday, w * 7 + d);
      if (date.getTime() > todayStart.getTime()) {
        days.push(null);
        continue;
      }
      const iso = toIsoDate(date);
      const count = countByDay.get(iso) ?? 0;
      if (count > 0) {
        total += count;
        weekTotal += count;
        activeDays += 1;
        if (date.getFullYear() === year) yearTotal += count;
      }
      days.push({ iso, count, level: levelFor(count), isToday: iso === toIsoDate(todayStart) });
    }
    if (weekTotal > bestWeek) bestWeek = weekTotal;
    weeks.push({ days });
  }

  return { weeks, months, total, activeDays, yearTotal, bestWeek, year };
}
