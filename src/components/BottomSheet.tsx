'use client';

import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useIsClient } from '@/lib/hooks';

interface HistoryGuard {
  onClose: () => void;
}

// Pilha de janelas/visões que capturam o botão voltar. Só a do topo reage ao "voltar".
// Independente de quantas camadas estejam abertas, existe UMA única entrada de histórico
// sentinela: assim, trocar de camada (ou fechar uma janela e abrir outra) não mexe no
// histórico, e o botão voltar sempre fecha apenas a camada do topo.
const guards: HistoryGuard[] = [];
let sentinelActive = false;
let ignorePops = 0;
let scheduledRelease = false;
let checkSentinelOnPop = false;

function pushSentinel() {
  try {
    window.history.pushState(
      { ...(window.history.state ?? {}), __pwSheet: Math.random().toString(36).slice(2) },
      '',
    );
    sentinelActive = true;
  } catch {
    sentinelActive = false;
  }
}

function handlePopState() {
  if (ignorePops > 0) {
    ignorePops -= 1;
    // Uma camada abriu enquanto a sentinela anterior ainda estava voltando: agora que o
    // histórico parou na entrada-base, cria a sentinela nova para essa camada.
    if (checkSentinelOnPop) {
      checkSentinelOnPop = false;
      if (guards.length > 0 && !sentinelActive) pushSentinel();
    }
    return;
  }
  // O usuário voltou: a sentinela foi consumida e a camada do topo fecha.
  sentinelActive = false;
  scheduledRelease = false;
  const top = guards[guards.length - 1];
  if (!top) return;
  guards.pop();
  // Ainda há camadas abertas (ex.: treino em tela cheia + janela por cima):
  // recoloca a sentinela para que o próximo "voltar" feche a camada seguinte.
  if (guards.length > 0) pushSentinel();
  top.onClose();
}

function addGuard(guard: HistoryGuard) {
  guards.push(guard);
  scheduledRelease = false; // cancela uma liberação agendada: a sentinela será reaproveitada
  window.addEventListener('popstate', handlePopState);
  if (ignorePops > 0) {
    // A liberação anterior ainda está a caminho: não empilha nada agora (dois pushes
    // seguidos de um "voltar" deixariam uma sentinela órfã). A sentinela desta camada
    // é criada pelo handlePopState assim que o "voltar" pendente terminar.
    checkSentinelOnPop = true;
    return;
  }
  if (!sentinelActive) pushSentinel();
}

function removeGuard(guard: HistoryGuard) {
  const index = guards.indexOf(guard);
  if (index >= 0) guards.splice(index, 1);
  if (guards.length > 0 || !sentinelActive) return;
  // Libera a sentinela só depois que o commit atual terminar: se outra camada abrir no mesmo
  // commit (ex.: fechar o menu e abrir "Finalizar", ou trocar treino ativo por "concluído"),
  // ela reaproveita a entrada e nenhuma navegação acontece.
  scheduledRelease = true;
  queueMicrotask(() => {
    if (!scheduledRelease) return;
    scheduledRelease = false;
    if (guards.length > 0 || !sentinelActive) return;
    // O ouvinte de popstate continua ativo: o "voltar" desta liberação precisa ser consumido
    // por ignorePops mesmo que nenhuma camada nova tenha aberto nesse meio-tempo.
    sentinelActive = false;
    ignorePops += 1;
    try {
      window.history.back();
    } catch {
      ignorePops = Math.max(0, ignorePops - 1);
      checkSentinelOnPop = false;
      if (guards.length > 0 && !sentinelActive) pushSentinel();
    }
  });
}

/**
 * Integra o botão voltar do Android: com uma janela aberta, "voltar" fecha a janela
 * em vez de sair do app. Ao fechar pelo botão X, remove a entrada de histórico criada.
 * Suporta camadas (ex.: treino em tela cheia + janela por cima): só a camada do topo fecha.
 */
export function useBackDismiss(open: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const guard: HistoryGuard = { onClose: () => onCloseRef.current() };
    addGuard(guard);
    return () => removeGuard(guard);
  }, [open]);
}

export function BottomSheet({
  open,
  onClose,
  title,
  eyebrow,
  children,
  dismissible = true,
  size = 'auto',
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  eyebrow?: string;
  children: ReactNode;
  dismissible?: boolean;
  size?: 'auto' | 'tall' | 'full';
}) {
  const mounted = useIsClient();
  const reduce = useReducedMotion();
  const dragControls = useDragControls();

  useBackDismiss(open, onClose);

  // Ao abrir uma janela, o fundo recua levemente além de ser escurecido pelo scrim.
  useEffect(() => {
    const el = document.getElementById('app-content');
    if (!el) return;
    el.classList.toggle('is-receded', open);
    return () => el.classList.remove('is-receded');
  }, [open]);

  if (!mounted) return null;

  const sheetTransition = reduce
    ? { duration: 0.18, ease: [0.2, 0, 0, 1] as const }
    : { type: 'spring' as const, bounce: 0, duration: 0.38 };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="sheet-root"
          className="sheet-root"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.2 } }}
        >
          <motion.div
            className="sheet-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0.15 : 0.28, ease: 'easeOut' }}
            onClick={() => dismissible && onClose()}
          />
          <motion.div
            className={`sheet sheet--${size}`}
            role="dialog"
            aria-modal="true"
            aria-label={title ?? 'Janela'}
            initial={reduce ? { opacity: 0 } : { y: '100%' }}
            animate={reduce ? { opacity: 1 } : { y: 0 }}
            exit={reduce ? { opacity: 0 } : { y: '100%', transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }}
            transition={sheetTransition}
            drag={dismissible && !reduce ? 'y' : false}
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.55 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 96 || info.velocity.y > 650) onClose();
            }}
          >
            <div
              className="sheet-grab"
              onPointerDown={(e) => {
                if (dismissible && !reduce) dragControls.start(e);
              }}
            >
              <span />
            </div>
            {(title || dismissible) && (
              <header className="sheet-head">
                <div className="sheet-head-text">
                  {eyebrow && <span className="eyebrow">{eyebrow}</span>}
                  {title && <h2>{title}</h2>}
                </div>
                {dismissible && (
                  <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
                    <X size={22} strokeWidth={2.2} />
                  </button>
                )}
              </header>
            )}
            <div className="sheet-body">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
