// Card #683: opens the photo a pilgrim picked for the Nusuk tool. A PDF is refused first with the Nusuk
// message; the rest (HEIC conversion, type and size checks) is the shared loader.

import { loadPhotoSource } from '@/lib/passport-photo/load-passport-photo-source';

import { NUSUK_PDF_MESSAGE, validateNusukSourceSize } from './nusuk-photo-rules';

import type { NusukPhotoKind } from './nusuk-photo-rules';
import type { LoadedPassportPhotoSource } from '@/lib/passport-photo/load-passport-photo-source';

const PDF_NAME_PATTERN = /\.pdf$/i;

export function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || PDF_NAME_PATTERN.test(file.name);
}

/** The decoded photo, or a Dutch message why it cannot be used for this kind. */
export function loadNusukSource(
  picked: File,
  kind: NusukPhotoKind,
): Promise<LoadedPassportPhotoSource> {
  if (isPdfFile(picked)) {
    return Promise.resolve({ source: null, error: NUSUK_PDF_MESSAGE });
  }
  return loadPhotoSource(picked, (width, height) => validateNusukSourceSize(kind, width, height));
}
