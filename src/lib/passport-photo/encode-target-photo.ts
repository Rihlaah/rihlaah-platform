// Card #683: canvas helpers for encoders with any output size and mime type. The 200 x 200 JPEG encoder
// (encode-passport-photo.ts) stays as it is; the Nusuk encoders build on these.

import type { PhotoCanvas } from './encode-passport-photo';
import type { CropTarget, TargetCropRect } from './target-crop-geometry';

const WHITE = '#ffffff';

export class TargetPhotoEncodingError extends Error {
  constructor(readonly reason: 'no_canvas' | 'too_large') {
    super(`Photo could not be encoded: ${reason}`);
    this.name = 'TargetPhotoEncodingError';
  }
}

export function createBrowserCanvas(): PhotoCanvas {
  return document.createElement('canvas');
}

/** Sizes the canvas, paints it white (transparent PNGs would turn black in a JPEG) and draws the rectangle. */
export function drawRectIntoCanvas(input: {
  canvas: PhotoCanvas;
  source: CanvasImageSource;
  rect: TargetCropRect;
  output: CropTarget;
}): void {
  const { canvas, source, rect, output } = input;
  canvas.width = output.width;
  canvas.height = output.height;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new TargetPhotoEncodingError('no_canvas');
  }
  context.fillStyle = WHITE;
  context.fillRect(0, 0, output.width, output.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    source,
    rect.x,
    rect.y,
    rect.width,
    rect.height,
    0,
    0,
    output.width,
    output.height,
  );
}

export function canvasToBlob(
  canvas: PhotoCanvas,
  mimeType: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new TargetPhotoEncodingError('no_canvas'))),
      mimeType,
      quality,
    );
  });
}
