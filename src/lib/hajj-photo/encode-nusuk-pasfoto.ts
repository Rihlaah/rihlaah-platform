// Card #683: the Nusuk pasfoto, a PNG of exactly 480 x 640 pixels and at most 1 MB. A busy photo can
// give a PNG above 1 MB; the fix is less detail, never other dimensions: the crop is drawn at a lower
// resolution and scaled back up inside the same 480 x 640 frame, which makes the PNG compress better.

import {
  canvasToBlob,
  createBrowserCanvas,
  drawRectIntoCanvas,
  TargetPhotoEncodingError,
} from '@/lib/passport-photo/encode-target-photo';

import { NUSUK_PASFOTO_RULES, NUSUK_PNG_DETAIL_STEPS } from './nusuk-photo-rules';

import type { PhotoCanvas } from '@/lib/passport-photo/encode-passport-photo';
import type { TargetCropRect } from '@/lib/passport-photo/target-crop-geometry';

export interface EncodedNusukPhoto {
  blob: Blob;
  width: number;
  height: number;
}

export interface EncodePasfotoInput {
  source: CanvasImageSource;
  rect: TargetCropRect;
  createCanvas?: () => PhotoCanvas;
}

const FRAME = { width: NUSUK_PASFOTO_RULES.width, height: NUSUK_PASFOTO_RULES.height };

function fits(blob: Blob): boolean {
  return blob.size <= NUSUK_PASFOTO_RULES.maxBytes;
}

/** Draws the crop at a share of the frame size, then scales that back up over the full frame. */
function drawWithReducedDetail(input: {
  frame: PhotoCanvas;
  scratch: PhotoCanvas;
  source: CanvasImageSource;
  rect: TargetCropRect;
  detail: number;
}): void {
  const { frame, scratch, source, rect, detail } = input;
  const reduced = {
    width: Math.max(1, Math.round(FRAME.width * detail)),
    height: Math.max(1, Math.round(FRAME.height * detail)),
  };
  drawRectIntoCanvas({ canvas: scratch, source, rect, output: reduced });
  const reducedRect = { x: 0, y: 0, ...reduced };
  drawRectIntoCanvas({
    canvas: frame,
    source: scratch as unknown as CanvasImageSource,
    rect: reducedRect,
    output: FRAME,
  });
}

/** The 480 x 640 PNG of the crop, or a TargetPhotoEncodingError when no detail level fits 1 MB. */
export async function encodeNusukPasfoto(input: EncodePasfotoInput): Promise<EncodedNusukPhoto> {
  const createCanvas = input.createCanvas ?? createBrowserCanvas;
  const frame = createCanvas();
  drawRectIntoCanvas({ canvas: frame, source: input.source, rect: input.rect, output: FRAME });
  const full = await canvasToBlob(frame, NUSUK_PASFOTO_RULES.mimeType);
  if (fits(full)) {
    return { blob: full, ...FRAME };
  }
  const scratch = createCanvas();
  for (const detail of NUSUK_PNG_DETAIL_STEPS) {
    drawWithReducedDetail({ frame, scratch, source: input.source, rect: input.rect, detail });
    const blob = await canvasToBlob(frame, NUSUK_PASFOTO_RULES.mimeType);
    if (fits(blob)) {
      return { blob, ...FRAME };
    }
  }
  throw new TargetPhotoEncodingError('too_large');
}
