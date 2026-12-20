'use client';

import { useSync } from './SyncProvider';
import { MorphIcon, type MorphIconName } from './ui';
import { formatTime } from '@/lib/format';

export function syncMeta(status: ReturnType<typeof useSync>['status'], pending: number, lastSyncedAt: string | null): {
  icon: MorphIconName;
  label: string;
  tone: 'ok' | 'busy' | 'warn' | 'off';
} {
  switch (status) {
    case 'synced':
      return {
        icon: 'cloudCheck',
        label: lastSyncedAt ? `Sincronizado ${formatTime(lastSyncedAt)}` : 'Sincronizado',
        tone: 'ok',
      };
    case 'syncing':
      return { icon: 'refresh', label: 'Sincronizando…', tone: 'busy' };
    case 'offline':
      return {
        icon: 'cloudOff',
        label: pending > 0 ? `Offline · ${pending} para enviar` : 'Offline',
        tone: 'off',
      };
    case 'error':
      return { icon: 'cloud', label: `${pending} pendente${pending === 1 ? '' : 's'} · tentar de novo`, tone: 'warn' };
    default:
      return {
        icon: 'cloud',
        label: pending > 0 ? `${pending} para enviar` : 'Para enviar',
        tone: 'warn',
      };
  }
}

export function SyncBadge({ compact = false }: { compact?: boolean }) {
  const sync = useSync();
  const meta = syncMeta(sync.status, sync.pending, sync.lastSyncedAt);
  return (
    <button
      type="button"
      className={`sync-badge sync-badge--${meta.tone}`}
      onClick={() => void sync.syncNow()}
      aria-label={`${meta.label}. Toque para sincronizar agora.`}
      title="Toque para sincronizar agora"
    >
      <MorphIcon name={meta.icon} size={16} strokeWidth={2.3} className={sync.status === 'syncing' ? 'is-spinning' : ''} />
      {!compact && <span>{meta.label}</span>}
    </button>
  );
}
