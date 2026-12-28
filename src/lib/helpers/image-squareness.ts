export interface ImageSize {
  width: number;
  height: number;
}

/** A pixel or two of rounding is still square: up to 2% difference between the sides. */
const MAX_SIDE_DIFFERENCE_RATIO = 0.02;

export function isSquareImage({ width, height }: ImageSize): boolean {
  if (width <= 0 || height <= 0) {
    return false;
  }
  return Math.abs(width - height) / Math.max(width, height) <= MAX_SIDE_DIFFERENCE_RATIO;
}

/** Natural size of an image file in the browser, or null when it cannot be decoded. */
export async function readImageSize(file: File): Promise<ImageSize | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return null;
  }
}
