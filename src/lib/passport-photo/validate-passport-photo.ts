// Server-side check of an uploaded passport photo (card #605): only a JPEG of
// exactly 200 x 200 pixels between 5 and 100 KB may be stored as a Pasfoto.

import { readJpegDimensions } from './jpeg-dimensions';
import {
  PASSPORT_PHOTO_MAX_BYTES,
  PASSPORT_PHOTO_MIN_BYTES,
  PASSPORT_PHOTO_SIZE_PX,
} from './passport-photo-rules';

export type PassportPhotoRejection = 'not_jpeg' | 'wrong_dimensions' | 'too_small' | 'too_large';

const JPEG_MIME_TYPES = new Set(['image/jpeg', 'image/jpg']);

export const PASSPORT_PHOTO_REJECTION_MESSAGES: Record<PassportPhotoRejection, string> = {
  not_jpeg: 'Een pasfoto moet een JPEG-afbeelding zijn.',
  wrong_dimensions: 'Een pasfoto moet precies 200 x 200 pixels zijn.',
  too_small: 'Een pasfoto moet minimaal 5 KB zijn.',
  too_large: 'Een pasfoto mag maximaal 100 KB zijn.',
};

function rejectionForByteLength(byteLength: number): PassportPhotoRejection | null {
  if (byteLength < PASSPORT_PHOTO_MIN_BYTES) {
    return 'too_small';
  }
  return byteLength > PASSPORT_PHOTO_MAX_BYTES ? 'too_large' : null;
}

/** Why the bytes are not a valid passport photo, or null when they are one. */
export function passportPhotoRejection(
  bytes: Uint8Array,
  mimeType: string,
): PassportPhotoRejection | null {
  if (!JPEG_MIME_TYPES.has(mimeType.toLowerCase())) {
    return 'not_jpeg';
  }
  const sizeRejection = rejectionForByteLength(bytes.length);
  if (sizeRejection) {
    return sizeRejection;
  }
  const dimensions = readJpegDimensions(bytes);
  if (!dimensions) {
    return 'not_jpeg';
  }
  const isExactSize =
    dimensions.width === PASSPORT_PHOTO_SIZE_PX && dimensions.height === PASSPORT_PHOTO_SIZE_PX;
  return isExactSize ? null : 'wrong_dimensions';
}

/** Why an uploaded file is not a valid passport photo, or null when it is one. */
export async function passportPhotoRejectionOfFile(
  file: File,
): Promise<PassportPhotoRejection | null> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return passportPhotoRejection(bytes, file.type);
}

/** Dutch refusal for an uploaded file, or null when it is a valid passport photo. */
export async function validatePassportPhotoFile(file: File): Promise<string | null> {
  const rejection = await passportPhotoRejectionOfFile(file);
  return rejection ? PASSPORT_PHOTO_REJECTION_MESSAGES[rejection] : null;
}
