// Upload preparation shared by every document picker. iPhones save photos as
// HEIC, which the server and most viewers cannot show: convert them to JPEG in
// the browser before upload. The converter is imported lazily, so it is only
// downloaded when somebody actually picks a HEIC/HEIF file.

export const DOCUMENT_UPLOAD_HINT = 'JPG, PNG, HEIC of PDF, maximaal 10 MB';
export const HEIC_CONVERSION_FAILED_MESSAGE =
  'Deze HEIC-foto kon niet worden omgezet. Probeer een JPG of PNG.';

const HEIC_MIME_TYPES = new Set(['image/heic', 'image/heif', 'image/heic-sequence']);
const HEIC_EXTENSION_PATTERN = /\.(heic|heif)$/i;
const JPEG_MIME_TYPE = 'image/jpeg';
const JPEG_QUALITY = 0.9;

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

async function convertHeicToJpeg(file: File): Promise<File> {
  try {
    const { heicTo } = await import('heic-to/csp');
    const blob = await heicTo({ blob: file, type: JPEG_MIME_TYPE, quality: JPEG_QUALITY });
    return new File([blob], toJpegFileName(file.name), {
      type: JPEG_MIME_TYPE,
      lastModified: file.lastModified,
    });
  } catch {
    throw new HeicConversionError();
  }
}

/** Returns the file to upload: a JPEG for HEIC/HEIF input, the same file otherwise. */
export async function prepareUploadFile(file: File): Promise<File> {
  return isHeicFile(file) ? convertHeicToJpeg(file) : file;
}
