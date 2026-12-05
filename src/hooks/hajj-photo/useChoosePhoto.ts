'use client';

// Card #683: "Foto kiezen": opens the picked file and, when it is usable, moves on to the crop.

import { useCallback } from 'react';

import { loadNusukSource } from '@/lib/hajj-photo/load-nusuk-source';

import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type { PassportPhotoSource } from '@/lib/passport-photo/load-passport-photo-source';

interface ChoosePhotoInput {
  kind: NusukPhotoKind;
  onBusyChange: (isBusy: boolean) => void;
  onError: (message: string | null) => void;
  onLoaded: (source: PassportPhotoSource) => void;
}

export function useChoosePhoto({ kind, onBusyChange, onError, onLoaded }: ChoosePhotoInput) {
  return useCallback(
    async (picked: File) => {
      onError(null);
      onBusyChange(true);
      const loaded = await loadNusukSource(picked, kind);
      onBusyChange(false);
      if (loaded.source) {
        onLoaded(loaded.source);
      } else {
        onError(loaded.error);
      }
    },
    [kind, onBusyChange, onError, onLoaded],
  );
}
