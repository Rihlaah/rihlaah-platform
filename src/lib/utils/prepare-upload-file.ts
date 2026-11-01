// Upload preparation shared by every document picker. iPhones save photos as
// HEIC, which the server and most viewers cannot show: convert them to JPEG in
// the browser before upload. The converter is imported lazily, so it is only
// downloaded when somebody actually picks a HEIC/HEIF file.

// Vercel rejects request bodies over ~4.5 MB with a plain-text 413 before our
// route runs, so every upload that goes through an API route is capped below it.
// eslint-disable-next-line no-magic-numbers -- 4 MiB expressed as MiB * KiB * bytes
export const MAX_ROUTE_UPLOAD_BYTES = 4 * 1024 * 1024;
export const UPLOAD_TOO_LARGE_MESSAGE = 'Bestand is te groot. Maximum 4 MB toegestaan';
export const DOCUMENT_UPLOAD_HINT = 'JPG, PNG, HEIC of PDF, maximaal 4 MB';
export const HEIC_CONVERSION_FAILED_MESSAGE =
  'Deze HEIC-foto kon niet worden omgezet. Probeer een JPG of PNG.';

const HEIC_MIME_TYPES = new Set(['image/heic', 'image/heif', 'image/heic-sequence']);
const HEIC_EXTENSION_PATTERN = /\.(heic|heif)$/i;
const JPEG_MIME_TYPE = 'image/jpeg';
// Tried in order until the JPEG fits MAX_ROUTE_UPLOAD_BYTES.
// eslint-disable-next-line no-magic-numbers -- JPEG quality ladder
const JPEG_QUALITY_STEPS = [0.9, 0.75, 0.6, 0.45];

export class HeicConversionError extends Error {
  constructor() {
    super(HEIC_CONVERSION_FAILED_MESSAGE);
    this.name = 'HeicConversionError';
  }
}

export function isHeicFile(file: File): boolean {
  return HEIC_MIME_TYPES.has(file.type.toLowerCase()) || HEIC_EXTENSION_PATTERN.test(file.name);
}

export function toJpegFileName(originalName: string): string {
  return HEIC_EXTENSION_PATTERN.test(originalName)
    ? originalName.replace(HEIC_EXTENSION_PATTERN, '.jpg')
    : `${originalName}.jpg`;
}

async function smallestFittingJpeg(
  heicTo: (options: { blob: Blob; type: string; quality: number }) => Promise<Blob | Blob[]>,
  file: File,
): Promise<Blob> {
  let smallest: Blob | null = null;
  for (const quality of JPEG_QUALITY_STEPS) {
    const output = await heicTo({ blob: file, type: JPEG_MIME_TYPE, quality });
    const blob = Array.isArray(output) ? output[0] : output;
    if (!smallest || blob.size < smallest.size) {
      smallest = blob;
    }
    if (blob.size <= MAX_ROUTE_UPLOAD_BYTES) {
      return blob;
    }
  }
  return smallest as Blob;
}

async function convertHeicToJpeg(file: File): Promise<File> {
  try {
    const { heicTo } = await import('heic-to/csp');
    const blob = await smallestFittingJpeg(heicTo, file);
    return new File([blob], toJpegFileName(file.name), {
      type: JPEG_MIME_TYPE,
      lastModified: file.lastModified,
    });
  } catch (error) {
    // The Dutch banner hides the cause; keep libheif's own message in the console.
    console.error(
      'HEIC conversion failed',
      { name: file.name, type: file.type, size: file.size },
      error,
    );
    throw new HeicConversionError();
  }
}

/** Dutch message when the file is too big for an upload route, otherwise null. */
export function validateUploadSize(file: File): string | null {
  return file.size > MAX_ROUTE_UPLOAD_BYTES ? UPLOAD_TOO_LARGE_MESSAGE : null;
}

/** Returns the file to upload: a JPEG for HEIC/HEIF input, the same file otherwise. */
export async function prepareUploadFile(file: File): Promise<File> {
  return isHeicFile(file) ? convertHeicToJpeg(file) : file;
}

export type PreparedUpload = { file: File; error: null } | { file: null; error: string };

/** Like prepareUploadFile, but reports a conversion failure as a Dutch message instead of throwing. */
export async function tryPrepareUploadFile(file: File): Promise<PreparedUpload> {
  try {
    return { file: await prepareUploadFile(file), error: null };
  } catch (error) {
    const message = error instanceof HeicConversionError ? error.message : null;
    return { file: null, error: message ?? HEIC_CONVERSION_FAILED_MESSAGE };
  }
}

/** The first file of a file input, prepared for upload; null when nothing is picked or conversion failed. */
export async function pickPreparedFile(
  input: { files?: FileList | null },
  onError: (message: string) => void,
): Promise<File | null> {
  const picked = input.files?.[0];
  if (!picked) {
    return null;
  }
  const prepared = await tryPrepareUploadFile(picked);
  if (!prepared.file) {
    onError(prepared.error);
  }
  return prepared.file;
}
