'use client';

import { Camera, ExternalLink, ImageOff, LoaderCircle, Video } from 'lucide-react';
import { useRef, useState } from 'react';
import { db, nowIso, putPhotoLocal } from '@/lib/db';
import { compressImage } from '@/lib/image';
import { exerciseById } from '@/lib/catalog';
import { BottomSheet } from './BottomSheet';
import { CurtainPhoto, ExerciseImage, useExercisePhoto } from './ExerciseMedia';
import { useToast } from './Toast';

export function DemoSheet({
  open,
  onClose,
  exerciseId,
  contextLabel,
}: {
  open: boolean;
  onClose: () => void;
  exerciseId: string;
  contextLabel?: string;
}) {
  const def = exerciseById(exerciseId);
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const { hasCustom } = useExercisePhoto(exerciseId);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  async function handleFile(file: File | undefined) {
    if (!file || photoBusy) return;
    setPhotoBusy(true);
    setPhotoError(null);
    try {
      const { blob, mime } = await compressImage(file);
      const existing = await db.photos.get(exerciseId);
      await putPhotoLocal({
        exerciseId,
        blob,
        mime,
        updatedAt: nowIso(),
        storagePath: existing?.storagePath ?? '',
        deletedAt: null,
      });
      toast('Foto atualizada. Já funciona offline.', 'success');
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(10);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Não foi possível salvar a foto.';
      setPhotoError(message);
      toast('Não foi possível salvar a foto.', 'error');
    } finally {
      setPhotoBusy(false);
    }
  }

  async function restoreReference() {
    if (photoBusy) return;
    setPhotoBusy(true);
    try {
      const existing = await db.photos.get(exerciseId);
      await putPhotoLocal({
        exerciseId,
        blob: null,
        mime: '',
        updatedAt: nowIso(),
        storagePath: existing?.storagePath ?? '',
        deletedAt: nowIso(),
      });
      toast('Foto de referência restaurada.');
    } finally {
      setPhotoBusy(false);
    }
  }

  const youtubeUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(def.videoQuery)}`;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      eyebrow={contextLabel ?? 'Como fazer'}
      title={def.name}
      size="tall"
    >
      <div className="demo-anim">
        <ExerciseImage exerciseId={exerciseId} variant="demo" className="demo-anim-img" alt={`Animação demonstrativa: ${def.name}`} eager />
        <span className="photo-tag">Animação demonstrativa</span>
      </div>

      <section className="machine-block" aria-label="Foto da máquina">
        <div className="machine-head">
          <div>
            <span className="eyebrow">ONDE ENCONTRAR</span>
            <p className="machine-name">{def.equipment}</p>
          </div>
          <span className={`pill ${hasCustom ? 'pill--accent' : 'pill--outline'}`}>
            {hasCustom ? 'Sua academia' : 'Referência'}
          </span>
        </div>

        <div className="machine-photo-wrap">
          <CurtainPhoto exerciseId={exerciseId} className="machine-photo" alt={`Referência visual: ${def.name}`} />
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="visually-hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            void handleFile(file);
          }}
        />
        <div className="photo-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fileRef.current?.click()}
            disabled={photoBusy}
          >
            {photoBusy ? <LoaderCircle size={17} className="spin" /> : <Camera size={17} />}
            {hasCustom ? 'Trocar foto' : 'Trocar pela foto da minha academia'}
          </button>
          {hasCustom && (
            <button type="button" className="text-action text-action--muted" onClick={() => void restoreReference()} disabled={photoBusy}>
              <ImageOff size={15} /> Usar foto de referência
            </button>
          )}
        </div>
        {photoError && <p className="inline-error">{photoError}</p>}
        <p className="photo-hint">
          {hasCustom
            ? 'Essa é a foto da sua academia. Ela aparece na hora, funciona offline e sincroniza quando houver internet.'
            : 'A imagem acima é uma referência (quadro da animação), não é a máquina da sua academia. Toque no botão para tirar ou escolher uma foto da sua.'}
        </p>
      </section>

      <section className="steps-block">
        <h3>Passo a passo</h3>
        <ol className="exercise-steps">
          {def.steps.map((step, index) => (
            <li key={index}>
              <span>{index + 1}</span>
              <p>{step}</p>
            </li>
          ))}
        </ol>
        {def.cue && <p className="exercise-cue">{def.cue}</p>}
        {def.muscles && <p className="muscles-line">Trabalha: {def.muscles}</p>}
      </section>

      <a className="btn btn-secondary btn-block" href={youtubeUrl} target="_blank" rel="noopener noreferrer">
        <Video size={19} /> Assistir vídeo no YouTube <ExternalLink size={16} />
      </a>
      <p className="sheet-credit">
        O vídeo abre no YouTube e precisa de internet. A animação e os passos ficam disponíveis offline.
      </p>
      <p className="sheet-credit">
        Animação e quadro de referência: Open Exercises Dataset, de Laurent Wu, licença CC BY 4.0 (recortados e convertidos para WebP).
      </p>
    </BottomSheet>
  );
}
