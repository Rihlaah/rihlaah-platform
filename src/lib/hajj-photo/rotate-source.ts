// Card #683: turns the passport photo a quarter turn clockwise ("Draaien"). The photo is redrawn on a
// canvas and re-opened as a new source, so the crop and the encoder never need to know about rotation.

import type { PassportPhotoSource } from '@/lib/passport-photo/load-passport-photo-source';

const QUARTER_TURN_RADIANS = Math.PI / 2;
const HALF = 2;
const PNG_MIME_TYPE = 'image/png';

function drawRotated(image: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalHeight;
  canvas.height = image.naturalWidth;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('no canvas');
  }
  context.translate(canvas.width / HALF, canvas.height / HALF);
  context.rotate(QUARTER_TURN_RADIANS);
  context.drawImage(image, -image.naturalWidth / HALF, -image.naturalHeight / HALF);
  return canvas;
}

function canvasToObjectUrl(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(URL.createObjectURL(blob)) : reject(new Error('no blob'))),
      PNG_MIME_TYPE,
    );
  });
}

function decode(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('decode failed'));
    image.src = objectUrl;
  });
}

/** A new source, rotated 90 degrees clockwise. The old source's object URL is released. */
export async function rotateSourceClockwise(
  source: PassportPhotoSource,
): Promise<PassportPhotoSource> {
  const objectUrl = await canvasToObjectUrl(drawRotated(source.image));
  const image = await decode(objectUrl);
  URL.revokeObjectURL(source.objectUrl);
  return {
    image,
    objectUrl,
    dimensions: { width: image.naturalWidth, height: image.naturalHeight },
  };
}
