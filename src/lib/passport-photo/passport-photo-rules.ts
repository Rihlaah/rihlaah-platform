// Card #605: the Saudi visa portal format for the passport photo ("Pasfoto")
// and the Dutch messages that go with it. Shared by the browser crop flow and
// the server-side upload checks, so both always agree.

export const PASSPORT_PHOTO_DOCUMENT_TYPE = 'pasfoto';
export const PASSPORT_PHOTO_DOCUMENT_LABEL = 'Pasfoto';
export const PASSPORT_PHOTO_SIZE_PX = 200;
// Cropping a 200x200 square without upscaling needs at least 200 px, but the
// visa portal asks for a sharp face: 400 x 400 is the advised minimum.
export const PASSPORT_PHOTO_MIN_SOURCE_PX = 400;
const BYTES_PER_KB = 1024;
// eslint-disable-next-line no-magic-numbers -- visa portal lower bound (5 KB)
export const PASSPORT_PHOTO_MIN_BYTES = 5 * BYTES_PER_KB;
// Visa portal upper bound (100 KB).
export const PASSPORT_PHOTO_MAX_BYTES = 100 * BYTES_PER_KB;
// Tried from best to worst until the JPEG fits the size window.
// eslint-disable-next-line no-magic-numbers -- JPEG quality ladder
export const PASSPORT_PHOTO_QUALITY_STEPS = [0.92, 0.85, 0.75, 0.65, 0.55, 0.45, 0.35, 0.25];

// The original never leaves the browser, so a large phone photo is fine; this only guards the decoder.
// eslint-disable-next-line no-magic-numbers -- 25 MiB expressed as MiB * KiB * bytes
export const PASSPORT_PHOTO_MAX_SOURCE_BYTES = 25 * BYTES_PER_KB * BYTES_PER_KB;
export const PASSPORT_PHOTO_SOURCE_TOO_LARGE_MESSAGE =
  'Deze foto is te groot (maximaal 25 MB). Kies een kleinere foto.';

export const PASSPORT_PHOTO_FILE_ACCEPT = 'image/jpeg,image/png,image/heic,image/heif,.heic,.heif';
export const PASSPORT_PHOTO_HINT = 'JPG, PNG of HEIC, minimaal 400 x 400 pixels';
export const PASSPORT_PHOTO_SOURCE_TOO_SMALL_MESSAGE = `Deze foto is te klein. Kies een foto van minimaal ${PASSPORT_PHOTO_MIN_SOURCE_PX} x ${PASSPORT_PHOTO_MIN_SOURCE_PX} pixels.`;
export const PASSPORT_PHOTO_UNSUPPORTED_MESSAGE =
  'Dit bestandstype wordt niet ondersteund. Kies een JPG, PNG of HEIC foto.';
export const PASSPORT_PHOTO_UNREADABLE_MESSAGE =
  'Deze foto kon niet worden geopend. Kies een andere foto.';
export const PASSPORT_PHOTO_DOES_NOT_FIT_MESSAGE =
  'Deze foto kan niet worden omgezet naar een pasfoto tussen 5 en 100 KB. Kies een andere foto.';

const SOURCE_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png']);

/** True for a normalized document_type that is the passport photo. */
export function isPassportPhotoType(documentType: string | null | undefined): boolean {
  return documentType?.trim().toLowerCase() === PASSPORT_PHOTO_DOCUMENT_TYPE;
}

/** JPEG and PNG directly; HEIC/HEIF is converted to JPEG before it gets here. */
export function isSupportedSourceType(mimeType: string): boolean {
  return SOURCE_MIME_TYPES.has(mimeType.toLowerCase());
}

/** Dutch refusal for a source photo smaller than the advised minimum, else null. */
export function validateSourceDimensions(width: number, height: number): string | null {
  const shortestSide = Math.min(width, height);
  return shortestSide < PASSPORT_PHOTO_MIN_SOURCE_PX
    ? PASSPORT_PHOTO_SOURCE_TOO_SMALL_MESSAGE
    : null;
}

/** True when a byte size lies inside the 5-100 KB window. */
export function fitsPassportPhotoSize(byteLength: number): boolean {
  return byteLength >= PASSPORT_PHOTO_MIN_BYTES && byteLength <= PASSPORT_PHOTO_MAX_BYTES;
}
