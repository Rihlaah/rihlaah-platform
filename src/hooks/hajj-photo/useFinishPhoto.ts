'use client';

// Card #683: "Naar controle": turns the current crop into the finished Nusuk file.

import { useCallback } from 'react';

import { buildNusukResult } from '@/lib/hajj-photo/build-nusuk-result';
import {
  NUSUK_ENCODING_FAILED_MESSAGE,
  NUSUK_PASFOTO_RULES,
} from '@/lib/hajj-photo/nusuk-photo-rules';
import { cropRectForTarget } from '@/lib/passport-photo/target-crop-geometry';

import type { useCropState } from './useCropState';
import type { NusukPhotoResult } from '@/lib/hajj-photo/build-nusuk-result';
import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type { CropTarget } from '@/lib/passport-photo/target-crop-geometry';

export const PASFOTO_TARGET: CropTarget = {
  width: NUSUK_PASFOTO_RULES.width,
  height: NUSUK_PASFOTO_RULES.height,
};

interface FinishPhotoInput {
  kind: NusukPhotoKind;
  crops: ReturnType<typeof useCropState>;
  onBusyChange: (isBusy: boolean) => void;
  onError: (message: string | null) => void;
  onDone: (result: NusukPhotoResult) => void;
}

export function useFinishPhoto({ kind, crops, onBusyChange, onError, onDone }: FinishPhotoInput) {
  const { source, pasfotoCrop, passportRect } = crops;
  return useCallback(async () => {
    if (!source || !pasfotoCrop || !passportRect) {
      return;
    }
    const frame = { image: source.dimensions, target: PASFOTO_TARGET };
    const rect = kind === 'pasfoto' ? cropRectForTarget(frame, pasfotoCrop) : passportRect;
    onBusyChange(true);
    onError(null);
    try {
      onDone(await buildNusukResult({ kind, source, rect }));
    } catch {
      onError(NUSUK_ENCODING_FAILED_MESSAGE);
    } finally {
      onBusyChange(false);
    }
  }, [kind, source, pasfotoCrop, passportRect, onBusyChange, onError, onDone]);
}
