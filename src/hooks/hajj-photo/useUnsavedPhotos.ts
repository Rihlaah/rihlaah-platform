'use client';

import { useCallback, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import type { PhotoToolStep } from './useNusukPhotoFlow';
import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';

const FIELD_OF = { pasfoto: 'photo_path', passport: 'passport_path' } as const;
const KINDS: NusukPhotoKind[] = ['pasfoto', 'passport'];

interface SentPhotos {
  photo_path: string | null;
  passport_path: string | null;
}

// Card #861: a photo that was chosen (the tool is on the crop or check screen) but is not in the
// form would be left out without a word, so the form asks first.
export function useUnsavedPhotos() {
  const steps = useRef<Partial<Record<NusukPhotoKind, PhotoToolStep>>>({});
  // The first slot of the open question; null while nothing is asked.
  const [askedFor, setAskedFor] = useState<NusukPhotoKind | null>(null);

  const noteStep = useCallback((kind: NusukPhotoKind, step: PhotoToolStep) => {
    steps.current[kind] = step;
  }, []);

  /** Opens the question when a chosen photo is not in the form: true when it did. */
  const ask = useCallback((form: SentPhotos) => {
    const unsaved = KINDS.find(
      (kind) => (steps.current[kind] ?? 'choose') !== 'choose' && !form[FIELD_OF[kind]],
    );
    setAskedFor(unsaved ?? null);
    return !!unsaved;
  }, []);

  // Rendered at once, so the caller can move the focus after the dialog is gone.
  const close = useCallback(() => flushSync(() => setAskedFor(null)), []);

  return { askedFor, noteStep, ask, close };
}

export type UnsavedPhotosController = ReturnType<typeof useUnsavedPhotos>;
