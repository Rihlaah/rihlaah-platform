// Card #683: the Nusuk passport photo, a JPEG whose longest side is at most 1200 px and at most 1 MB.
// The quality ladder runs first; if even the lowest quality is too heavy, the picture shrinks a bit
// and the ladder runs again.

import {
  canvasToBlob,
  createBrowserCanvas,
  drawRectIntoCanvas,
  TargetPhotoEncodingError,
} from '@/lib/passport-photo/encode-target-photo';

import {
  NUSUK_JPEG_QUALITY_STEPS,
  NUSUK_PASSPORT_RULES,
  NUSUK_PASSPORT_SHRINK_FACTOR,
} from './nusuk-photo-rules';

import type { EncodedNusukPhoto } from './encode-nusuk-pasfoto';
import type { PhotoCanvas } from '@/lib/passport-photo/encode-passport-photo';
import type { CropTarget, TargetCropRect } from '@/lib/passport-photo/target-crop-geometry';

export interface EncodePassportInput {
  source: CanvasImageSource;
  rect: TargetCropRect;
  createCanvas?: () => PhotoCanvas;
}

const MAX_SHRINK_ROUNDS = 8;

/** Output size: the crop's own size, scaled down (never up) so the longest side is at most 1200 px. */
export function passportOutputSize(rect: TargetCropRect): CropTarget {
  const longSide = Math.max(rect.width, rect.height);
  const scale = Math.min(1, NUSUK_PASSPORT_RULES.maxLongSide / longSide);
  return {
    width: Math.max(1, Math.round(rect.width * scale)),
    height: Math.max(1, Math.round(rect.height * scale)),
  };
}

function shrunk(size: CropTarget, round: number): CropTarget {
  const factor = NUSUK_PASSPORT_SHRINK_FACTOR ** round;
  return {
    width: Math.max(1, Math.round(size.width * factor)),
    height: Math.max(1, Math.round(size.height * factor)),
  };
}

async function firstFittingQuality(canvas: PhotoCanvas): Promise<Blob | null> {
  for (const quality of NUSUK_JPEG_QUALITY_STEPS) {
    const blob = await canvasToBlob(canvas, NUSUK_PASSPORT_RULES.mimeType, quality);
    if (blob.size <= NUSUK_PASSPORT_RULES.maxBytes) {
      return blob;
    }
  }
  return null;
}

/** The JPEG of the crop, or a TargetPhotoEncodingError when nothing fits 1 MB. */
export async function encodeNusukPassport(input: EncodePassportInput): Promise<EncodedNusukPhoto> {
  const canvas = (input.createCanvas ?? createBrowserCanvas)();
  const baseSize = passportOutputSize(input.rect);
  for (let round = 0; round < MAX_SHRINK_ROUNDS; round++) {
    const output = shrunk(baseSize, round);
    drawRectIntoCanvas({ canvas, source: input.source, rect: input.rect, output });
    const blob = await firstFittingQuality(canvas);
    if (blob) {
      return { blob, ...output };
    }
  }
  throw new TargetPhotoEncodingError('too_large');
}
