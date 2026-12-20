'use client';

import { ArrowRight, ChevronDown, ChevronUp, Repeat2, RotateCcw, Search, Timer } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EXERCISE_LIST, exerciseById } from '@/lib/catalog';
import type { SessionExercise, SetLog, WorkoutKind } from '@/lib/types';
import { BottomSheet } from './BottomSheet';
import { ExerciseImage } from './ExerciseMedia';

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function BusySheet({
  open,
  onClose,
  slot,
  logsForSlot,
  hasAnySets,
  sessionKind,
  onSwap,
  onRevert,
  onPlanB,
}: {
  open: boolean;
  onClose: () => void;
  slot: SessionExercise | null;
  logsForSlot: SetLog[];
  hasAnySets: boolean;
  sessionKind: WorkoutKind;
  onSwap: (exerciseId: string) => void;
  onRevert: () => void;
  onPlanB: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const [query, setQuery] = useState('');
  // Ao reabrir a janela (ou trocar de exercício), a busca e a lista completa recomeçam fechadas.
  const resetKey = `${open}:${slot?.exerciseId ?? ''}:${slot?.performedId ?? ''}`;
  const [lastResetKey, setLastResetKey] = useState(resetKey);
  if (lastResetKey !== resetKey) {
    setLastResetKey(resetKey);
    if (open) {
      setShowAll(false);
      setQuery('');
    }
  }

  const planned = slot ? exerciseById(slot.exerciseId) : null;
  const current = slot ? exerciseById(slot.performedId) : null;

  const suggestions = useMemo(() => {
    if (!slot) return [];
    const ids: string[] = [];
    const push = (list: string[]) => {
      for (const id of list) {
        if (id === slot.performedId) continue;
        if (slot.swapped && id === slot.exerciseId) continue;
        if (!ids.includes(id)) ids.push(id);
      }
    };
    push(planned?.alternatives ?? []);
    if (slot.swapped) push(current?.alternatives ?? []);
    return ids.map((id) => exerciseById(id));
  }, [slot, planned, current]);

  const allExercises = useMemo(() => {
    const q = normalize(query);
    return EXERCISE_LIST.filter((ex) => {
      if (slot && ex.id === slot.performedId) return false;
      if (!q) return true;
      return normalize(`${ex.name} ${ex.muscles} ${ex.equipment}`).includes(q);
    }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [query, slot]);

  if (!slot || !planned || !current) {
    return (
      <BottomSheet open={open} onClose={onClose} title="Máquina ocupada?">
        <p className="sheet-lead">Escolha um exercício na lista para trocar.</p>
      </BottomSheet>
    );
  }

  const startedHere = logsForSlot.length > 0;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      eyebrow="Máquina ocupada"
      title="Trocar exercício"
      size="tall"
    >
      <p className="sheet-lead">
        {startedHere
          ? `As séries já registradas de ${current.name} continuam contando. As próximas serão do exercício que você escolher.`
          : 'Escolha uma troca para hoje. A progressão continua ligada ao lugar deste exercício no plano; ajuste a carga na hora.'}
      </p>

      {slot.swapped && (
        <div className="swap-revert">
          <div>
            <span className="eyebrow">TROCADO PARA</span>
            <strong>{current.name}</strong>
            <span className="muted small">No lugar de {planned.name}</span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onRevert}>
            <RotateCcw size={16} /> Voltar ao original
          </button>
        </div>
      )}

      {suggestions.length > 0 && (
        <section className="busy-section">
          <h3 className="sheet-subtitle">Trocas sugeridas</h3>
          <ul className="swap-list">
            {suggestions.map((ex) => (
              <li key={ex.id}>
                <button type="button" className="swap-row" onClick={() => onSwap(ex.id)}>
                  <ExerciseImage exerciseId={ex.id} className="swap-thumb" alt="" />
                  <span className="swap-text">
                    <strong>{ex.name}</strong>
                    <span>{ex.muscles}</span>
                  </span>
                  <span className="swap-action">
                    Trocar <ArrowRight size={17} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="busy-section">
        <button
          type="button"
          className="collapse-toggle"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
        >
          <span>
            <strong>Ver todos os exercícios</strong>
            <small>Escolha qualquer exercício do app ({EXERCISE_LIST.length} opções)</small>
          </span>
          {showAll ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
        </button>

        {showAll && (
          <div className="all-exercises">
            <div className="search-box">
              <Search size={18} aria-hidden="true" />
              <input
                type="search"
                inputMode="search"
                placeholder="Buscar por nome ou músculo"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Buscar exercício"
              />
            </div>
            {allExercises.length === 0 ? (
              <p className="sheet-note">Nenhum exercício encontrado com “{query}”.</p>
            ) : (
              <ul className="swap-list swap-list--compact">
                {allExercises.map((ex) => (
                  <li key={ex.id}>
                    <button type="button" className="swap-row" onClick={() => onSwap(ex.id)}>
                      <ExerciseImage exerciseId={ex.id} className="swap-thumb" alt="" />
                      <span className="swap-text">
                        <strong>{ex.name}</strong>
                        <span>{ex.muscles}</span>
                      </span>
                      <span className="swap-action">
                        Trocar <ArrowRight size={17} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {sessionKind === 'full' && (
        <section className="planb-card">
          <div className="planb-card-head">
            <span className="planb-icon">
              <Timer size={19} />
            </span>
            <div>
              <strong>Sem tempo hoje?</strong>
              <p>O Plano B faz o mesmo treino em cerca de 30 minutos, com menos séries e os principais exercícios.</p>
            </div>
          </div>
          {!hasAnySets ? (
            <button type="button" className="btn btn-secondary btn-block" onClick={onPlanB}>
              <Repeat2 size={18} /> Usar o Plano B neste treino
            </button>
          ) : (
            <p className="sheet-note">
              O Plano B só pode ser escolhido antes da primeira série. Se o tempo apertou, finalize o treino pelo menu e
              comece o Plano B no próximo.
            </p>
          )}
        </section>
      )}
    </BottomSheet>
  );
}
