'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '@/lib/db';
import { cn } from '@/lib/format';

// Cache de URLs de blob por foto: a mesma foto sempre reaproveita a mesma URL,
// e a URL é liberada junto com o Blob (WeakMap) sem risco de revogar cedo demais.
const blobUrls = new WeakMap<Blob, string>();

function blobToUrl(blob: Blob | null): string | null {
  if (!blob) return null;
  let url = blobUrls.get(blob);
  if (!url) {
    url = URL.createObjectURL(blob);
    blobUrls.set(blob, url);
  }
  return url;
}

/** URL da foto da academia (blob local) para um exercício, se existir. */
export function useExercisePhoto(exerciseId: string): {
  customUrl: string | null;
  hasCustom: boolean;
  updatedAt: string | null;
} {
  const record = useLiveQuery(() => db.photos.get(exerciseId), [exerciseId]);
  const blob = record && record.blob && !record.deletedAt ? record.blob : null;
  const url = blobToUrl(blob);
  return { customUrl: url, hasCustom: Boolean(url), updatedAt: record?.updatedAt ?? null };
}

export function referenceSrc(exerciseId: string, variant: 'ref' | 'demo' = 'ref'): string {
  return `/exercises/${variant}/${exerciseId}.webp`;
}

/** Imagem simples (sem cortina): usa a foto da academia quando existir, senão a referência. */
export function ExerciseImage({
  exerciseId,
  variant = 'ref',
  className,
  alt,
  eager = false,
}: {
  exerciseId: string;
  variant?: 'ref' | 'demo';
  className?: string;
  alt?: string;
  eager?: boolean;
}) {
  const { customUrl } = useExercisePhoto(exerciseId);
  const src = variant === 'ref' && customUrl ? customUrl : referenceSrc(exerciseId, variant);
  return (
    <img
      src={src}
      alt={alt ?? 'Demonstração do exercício'}
      className={className}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      draggable={false}
    />
  );
}

/**
 * Imagem revelada como uma cortina da esquerda para a direita.
 * Fica fechada até a imagem estar carregada (sem piscar) e então faz a varredura uma vez.
 */
export function CurtainPhoto({
  exerciseId,
  variant = 'ref',
  className,
  alt,
  eager = true,
}: {
  exerciseId: string;
  variant?: 'ref' | 'demo';
  className?: string;
  alt?: string;
  eager?: boolean;
}) {
  const { customUrl } = useExercisePhoto(exerciseId);
  const src = variant === 'ref' && customUrl ? customUrl : referenceSrc(exerciseId, variant);
  // Guardamos qual src já carregou: se a imagem mudar (troca de foto/exercício), a cortina fecha sozinha.
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const loaded = loadedSrc === src;

  return (
    <div className={cn('curtain', loaded && 'is-ready', className)}>
      <img
        key={src}
        src={src}
        alt={alt ?? 'Foto de referência do exercício'}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        onLoad={() => setLoadedSrc(src)}
        onError={() => setLoadedSrc(src)}
      />
    </div>
  );
}
