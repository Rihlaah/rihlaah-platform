'use client';

// Card #683: the loaded photo and the two crops that belong to it (3:4 for the pasfoto, free for the
// passport). Loading or rotating a photo resets the crops, and the object URLs are released on change.

import { useCallback, useEffect, useState } from 'react';

import { fullRect } from '@/lib/hajj-photo/free-rect-geometry';
import { initialCrop } from '@/lib/passport-photo/crop-geometry';

import type { CropState } from '@/lib/passport-photo/crop-geometry';
import type { PassportPhotoSource } from '@/lib/passport-photo/load-passport-photo-source';
import type { TargetCropRect } from '@/lib/passport-photo/target-crop-geometry';

export function useCropState() {
  const [source, setSource] = useState<PassportPhotoSource | null>(null);
  const [pasfotoCrop, setPasfotoCrop] = useState<CropState | null>(null);
  const [passportRect, setPassportRect] = useState<TargetCropRect | null>(null);

  useEffect(
    () => () => {
      if (source) {
        URL.revokeObjectURL(source.objectUrl);
      }
    },
    [source],
  );

  const applySource = useCallback((next: PassportPhotoSource | null) => {
    setSource(next);
    setPasfotoCrop(next ? initialCrop(next.dimensions) : null);
    setPassportRect(next ? fullRect(next.dimensions) : null);
  }, []);

  return { source, pasfotoCrop, passportRect, setPasfotoCrop, setPassportRect, applySource };
}
