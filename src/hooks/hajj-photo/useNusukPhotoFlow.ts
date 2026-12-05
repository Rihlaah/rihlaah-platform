'use client';

// Card #683: the state of one photo tool run: Foto kiezen -> Bijsnijden -> Controle. The components only
// draw; every transition lives here.

import { useCallback, useEffect, useState } from 'react';

import { rotateSourceClockwise } from '@/lib/hajj-photo/rotate-source';

import { useChoosePhoto } from './useChoosePhoto';
import { useCropState } from './useCropState';
import { useFinishPhoto } from './useFinishPhoto';

import type { NusukPhotoResult } from '@/lib/hajj-photo/build-nusuk-result';
import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type { PassportPhotoSource } from '@/lib/passport-photo/load-passport-photo-source';

export type PhotoToolStep = 'choose' | 'crop' | 'review';

export function useNusukPhotoFlow(kind: NusukPhotoKind) {
  const crops = useCropState();
  const [step, setStep] = useState<PhotoToolStep>('choose');
  const [result, setResult] = useState<NusukPhotoResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const { source, applySource } = crops;
  const busy = { onBusyChange: setIsBusy, onError: setError };

  useEffect(
    () => () => {
      if (result) {
        URL.revokeObjectURL(result.previewUrl);
      }
    },
    [result],
  );

  const onLoaded = useCallback(
    (loaded: PassportPhotoSource) => {
      applySource(loaded);
      setStep('crop');
    },
    [applySource],
  );
  const choose = useChoosePhoto({ kind, onLoaded, ...busy });

  const rotate = useCallback(async () => {
    if (source) {
      applySource(await rotateSourceClockwise(source));
    }
  }, [source, applySource]);

  const onDone = useCallback((built: NusukPhotoResult) => {
    setResult(built);
    setStep('review');
  }, []);
  const finish = useFinishPhoto({ kind, crops, onDone, ...busy });

  const backToCrop = useCallback(() => {
    setResult(null);
    setStep('crop');
  }, []);

  const startOver = useCallback(() => {
    setResult(null);
    applySource(null);
    setError(null);
    setStep('choose');
  }, [applySource]);

  return { ...crops, step, result, error, isBusy, choose, rotate, finish, backToCrop, startOver };
}
