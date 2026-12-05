// Card #683: decodes an encoded photo back into (small) pixel data, for the background check.

import type { PixelData } from './background-check';

const SAMPLE_WIDTH_PX = 96;

function decode(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('decode failed'));
    image.src = url;
  });
}

/** The photo scaled to 96 px wide, as RGBA pixel data. */
export async function readBlobPixels(blob: Blob): Promise<PixelData> {
  const url = URL.createObjectURL(blob);
  try {
    const image = await decode(url);
    const width = SAMPLE_WIDTH_PX;
    const height = Math.round((image.naturalHeight * width) / image.naturalWidth);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) {
      throw new Error('no canvas');
    }
    context.drawImage(image, 0, 0, width, height);
    return { data: context.getImageData(0, 0, width, height).data, width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}
