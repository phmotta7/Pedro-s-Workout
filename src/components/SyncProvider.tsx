'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { db, getMeta } from '@/lib/db';
import { useOnline } from '@/lib/hooks';
import { syncNow as runSync } from '@/lib/sync';

export type SyncStatus = 'offline' | 'syncing' | 'pending' | 'error' | 'synced';

export interface SyncInfo {
  status: SyncStatus;
  pending: number;
  lastSyncedAt: string | null;
  lastError: string | null;
  online: boolean;
  syncNow: () => Promise<boolean>;
}

const SyncContext = createContext<SyncInfo | null>(null);

export function useSync(): SyncInfo {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error('useSync precisa estar dentro de SyncProvider');
  return ctx;
}

export function SyncProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const pending = useLiveQuery(() => db.outbox.count(), [], 0) ?? 0;
  const [syncing, setSyncing] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const online = useOnline();

  const runningRef = useRef(false);
  const runRef = useRef<() => Promise<boolean>>(async () => false);
  const firstPendingEffectRef = useRef(false);

  const run = useCallback(async (): Promise<boolean> => {
    if (runningRef.current) return false;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
    runningRef.current = true;
    setSyncing(true);
    try {
      const result = await runSync(userId);
      if (result.ok) {
        setLastError(null);
        setLastSyncedAt(await getMeta('lastSyncedAt'));
        const left = await db.outbox.count();
        if (left > 0) {
          window.setTimeout(() => {
            void runRef.current();
          }, 200);
        }
        return true;
      }
      if (typeof navigator === 'undefined' || navigator.onLine) {
        setLastError(result.error ?? 'Falha ao sincronizar');
      }
      return false;
    } finally {
      runningRef.current = false;
      setSyncing(false);
    }
  }, [userId]);

  useEffect(() => {
    runRef.current = run;
  }, [run]);

  // Estado inicial: última sincronização gravada no aparelho.
  useEffect(() => {
    void getMeta('lastSyncedAt').then((value) => setLastSyncedAt(value));
  }, []);

  // Primeira sincronização e reação a novas alterações na fila.
  useEffect(() => {
    if (!online) return;
    if (pending === 0 && firstPendingEffectRef.current) return;
    const delay = pending > 0 ? 260 : 40;
    const timer = window.setTimeout(() => {
      firstPendingEffectRef.current = true;
      void runRef.current();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [pending, online]);

  // Reconexão: tenta sincronizar assim que a internet volta.
  useEffect(() => {
    const onOnline = () => {
      window.setTimeout(() => {
        void runRef.current();
      }, 350);
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  // Rede de segurança: sincroniza periodicamente e ao voltar para o app.
  useEffect(() => {
    const tick = () => {
      if (navigator.onLine && document.visibilityState === 'visible') {
        void runRef.current();
      }
    };
    const interval = window.setInterval(tick, 45000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const status: SyncStatus = !online
    ? 'offline'
    : syncing
      ? 'syncing'
      : pending > 0
        ? lastError
          ? 'error'
          : 'pending'
        : 'synced';

  const value = useMemo<SyncInfo>(
    () => ({
      status,
      pending,
      lastSyncedAt,
      lastError,
      online,
      syncNow: run,
    }),
    [status, pending, lastSyncedAt, lastError, online, run],
  );

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}
