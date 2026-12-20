export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
const nfSigned = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
});

export function formatInt(n: number): string {
  return nf0.format(n);
}

export function formatNum(n: number, digits: 0 | 1 = 1): string {
  return digits === 0 ? nf0.format(n) : nf1.format(n);
}

export function formatKg(n: number | null | undefined): string {
  if (n == null) return '—';
  return `${nf1.format(n)} kg`;
}

export function formatKgNumber(n: number): string {
  return nf1.format(n);
}

export function formatSigned(n: number | null | undefined, digits: 1 | 0 = 1): string {
  if (n == null) return '—';
  const rounded = digits === 0 ? Math.round(n) : Math.round(n * 10) / 10;
  if (rounded === 0) return digits === 0 ? '0' : '0,0';
  return digits === 0 ? `${rounded > 0 ? '+' : '−'}${nf0.format(Math.abs(rounded))}` : nfSigned.format(rounded).replace('-', '−');
}

export function formatPercent(fraction: number, digits = 0): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'percent',
    maximumFractionDigits: digits,
  }).format(fraction);
}

export function formatNumber(n: number, digits = 1): string {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(n);
}

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

/** Interpreta YYYY-MM-DD como data local (meio-dia) para evitar troca de dia por fuso. */
export function parseIsoDate(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return new Date(value);
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function formatDateShort(value: string | null | undefined): string {
  if (!value) return '—';
  const d = value.length === 10 ? parseIsoDate(value) : new Date(value);
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' }).format(d);
}

export function formatDateFull(value: string | null | undefined): string {
  if (!value) return '—';
  const d = value.length === 10 ? parseIsoDate(value) : new Date(value);
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(d).replace('.', '');
}

export function formatDateLong(value: Date = new Date()): string {
  const text = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(value);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

export function formatDuration(startIso: string, endIso: string = new Date().toISOString()): string {
  const ms = Math.max(0, new Date(endIso).getTime() - new Date(startIso).getTime());
  const minutes = Math.round(ms / 60000);
  if (minutes < 1) return 'menos de 1 min';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function greetingFor(date: Date = new Date()): string {
  const h = date.getHours();
  if (h < 5) return 'Boa madrugada';
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function weekdayShort(value: string): string {
  const d = value.length === 10 ? parseIsoDate(value) : new Date(value);
  return new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(d).replace('.', '');
}

export function ordinal(n: number): string {
  return `${n}º`;
}

export function setsLabel(n: number): string {
  return n === 1 ? '1 série' : `${n} séries`;
}

export function targetLabel(weight: number | null, reps: number, low?: number, high?: number): string {
  const range = low != null && high != null ? `${low}–${high}` : `${reps}`;
  if (weight == null) return `Sem histórico · comece leve · meta ${reps} reps (faixa ${range})`;
  return `${formatKgNumber(weight)} kg × ${reps} reps · faixa ${range}`;
}
