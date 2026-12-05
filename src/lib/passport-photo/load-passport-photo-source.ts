// Opens the photo the pilgrim picked so it can be cropped in the browser
// (card #605). HEIC/HEIF is converted to JPEG first with the same converter
// as the passport copy upload; the original never leaves the browser.

import { tryPrepareUploadFile } from '@/lib/utils/prepare-upload-file';

import {
  isSupportedSourceType,
  PASSPORT_PHOTO_MAX_SOURCE_BYTES,
  PASSPORT_PHOTO_SOURCE_TOO_LARGE_MESSAGE,
  PASSPORT_PHOTO_UNREADABLE_MESSAGE,
  PASSPORT_PHOTO_UNSUPPORTED_MESSAGE,
  validateSourceDimensions,
} from './passport-photo-rules';

import type { ImageDimensions } from './jpeg-dimensions';

export interface PassportPhotoSource {
  image: HTMLImageElement;
  dimensions: ImageDimensions;
  objectUrl: string;
}

export type LoadedPassportPhotoSource =
  { source: PassportPhotoSource; error: null } | { source: null; error: string };

function decodeImage(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('image decode failed'));
    image.src = objectUrl;
  });
}

/** Dutch refusal for a source photo of this size, or null when it is big enough. */
export type SourceSizeValidator = (width: number, height: number) => string | null;

async function openImage(
  file: File,
  validateSize: SourceSizeValidator,
): Promise<LoadedPassportPhotoSource> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await decodeImage(objectUrl);
    const dimensions = { width: image.naturalWidth, height: image.naturalHeight };
    const sizeError = validateSize(dimensions.width, dimensions.height);
    if (sizeError) {
      URL.revokeObjectURL(objectUrl);
      return { source: null, error: sizeError };
    }
    return { source: { image, dimensions, objectUrl }, error: null };
  } catch {
    URL.revokeObjectURL(objectUrl);
    return { source: null, error: PASSPORT_PHOTO_UNREADABLE_MESSAGE };
  }
}

/** The decoded photo, or a Dutch message why it cannot be used, judged by the given size rule. */
export async function loadPhotoSource(
  picked: File,
  validateSize: SourceSizeValidator,
): Promise<LoadedPassportPhotoSource> {
  if (picked.size > PASSPORT_PHOTO_MAX_SOURCE_BYTES) {
    return { source: null, error: PASSPORT_PHOTO_SOURCE_TOO_LARGE_MESSAGE };
  }
  const prepared = await tryPrepareUploadFile(picked);
  if (!prepared.file) {
    return { source: null, error: prepared.error };
  }
  if (!isSupportedSourceType(prepared.file.type)) {
    return { source: null, error: PASSPORT_PHOTO_UNSUPPORTED_MESSAGE };
  }
  return openImage(prepared.file, validateSize);
}

/** The decoded photo, or a Dutch message why it cannot be used. */
export function loadPassportPhotoSource(picked: File): Promise<LoadedPassportPhotoSource> {
  return loadPhotoSource(picked, validateSourceDimensions);
}
