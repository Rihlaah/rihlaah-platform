// Draws the cropped square into a 200 x 200 canvas and encodes it as a JPEG
// that fits the visa portal's 5-100 KB window (card #605). Quality is reduced
// step by step until the file is small enough. The canvas factory is
// injectable so the loop is unit-testable without a real canvas.

import {
  PASSPORT_PHOTO_MAX_BYTES,
  PASSPORT_PHOTO_MIN_BYTES,
  PASSPORT_PHOTO_QUALITY_STEPS,
  PASSPORT_PHOTO_SIZE_PX,
} from './passport-photo-rules';

import type { CropRect } from './crop-geometry';

const JPEG_MIME_TYPE = 'image/jpeg';
const BEST_QUALITY = 1;
const WHITE = '#ffffff';

export interface PhotoCanvas {
  width: number;
  height: number;
  getContext(
    contextId: '2d',
  ): Pick<
    CanvasRenderingContext2D,
    'drawImage' | 'fillRect' | 'fillStyle' | 'imageSmoothingQuality'
  > | null;
  toBlob(callback: (blob: Blob | null) => void, type?: string, quality?: number): void;
}

export type CreatePhotoCanvas = () => PhotoCanvas;

export class PassportPhotoEncodingError extends Error {
  constructor(readonly reason: 'too_large' | 'too_small' | 'no_canvas') {
    super(`Passport photo could not be encoded: ${reason}`);
    this.name = 'PassportPhotoEncodingError';
  }
}

function defaultCreateCanvas(): PhotoCanvas {
  return document.createElement('canvas');
}

function toJpegBlob(canvas: PhotoCanvas, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new PassportPhotoEncodingError('no_canvas'))),
      JPEG_MIME_TYPE,
      quality,
    );
  });
}

function drawCrop(canvas: PhotoCanvas, source: CanvasImageSource, rect: CropRect): void {
  canvas.width = PASSPORT_PHOTO_SIZE_PX;
  canvas.height = PASSPORT_PHOTO_SIZE_PX;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new PassportPhotoEncodingError('no_canvas');
  }
  // A transparent PNG would otherwise turn black in the JPEG.
  context.fillStyle = WHITE;
  context.fillRect(0, 0, PASSPORT_PHOTO_SIZE_PX, PASSPORT_PHOTO_SIZE_PX);
  context.imageSmoothingQuality = 'high';
  const size = PASSPORT_PHOTO_SIZE_PX;
  context.drawImage(source, rect.x, rect.y, rect.side, rect.side, 0, 0, size, size);
}

/** A very plain photo can come out under 5 KB; the best quality is its last chance. */
async function bestQualityBlob(canvas: PhotoCanvas): Promise<Blob> {
  const best = await toJpegBlob(canvas, BEST_QUALITY);
  if (best.size < PASSPORT_PHOTO_MIN_BYTES) {
    throw new PassportPhotoEncodingError('too_small');
  }
  if (best.size > PASSPORT_PHOTO_MAX_BYTES) {
    throw new PassportPhotoEncodingError('too_large');
  }
  return best;
}

async function firstFittingBlob(canvas: PhotoCanvas): Promise<Blob> {
  for (const quality of PASSPORT_PHOTO_QUALITY_STEPS) {
    const blob = await toJpegBlob(canvas, quality);
    if (blob.size < PASSPORT_PHOTO_MIN_BYTES) {
      return bestQualityBlob(canvas);
    }
    if (blob.size <= PASSPORT_PHOTO_MAX_BYTES) {
      return blob;
    }
  }
  throw new PassportPhotoEncodingError('too_large');
}

/** The 200 x 200 JPEG of the crop, between 5 and 100 KB, or a PassportPhotoEncodingError. */
export async function encodePassportPhoto(input: {
  source: CanvasImageSource;
  rect: CropRect;
  createCanvas?: CreatePhotoCanvas;
}): Promise<Blob> {
  const canvas = (input.createCanvas ?? defaultCreateCanvas)();
  drawCrop(canvas, input.source, input.rect);
  return firstFittingBlob(canvas);
}

/** The encoded photo as an upload-ready File. */
export function toPassportPhotoFile(blob: Blob): File {
  return new File([blob], `pasfoto_${Date.now()}.jpg`, { type: JPEG_MIME_TYPE });
}
