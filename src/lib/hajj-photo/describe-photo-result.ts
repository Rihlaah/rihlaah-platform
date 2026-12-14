// Card #683: the "Controle" line ("480 × 640 px · 312 kB · PNG") and the file handed to the caller.

import { isolateLeftToRight } from '@/lib/i18n/bidi';

import { NUSUK_PASFOTO_RULES, NUSUK_PASSPORT_RULES, nusukFileName } from './nusuk-photo-rules';

import type { NusukPhotoKind } from './nusuk-photo-rules';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';

const BYTES_PER_KB = 1024;
const BYTES_PER_MB = BYTES_PER_KB * BYTES_PER_KB;
const MB_DECIMALS = 2;

/** The language of the line: `translate` reads the `hajj.public` namespace. */
export interface PhotoTextLanguage {
  locale: EnabledLocale;
  translate: Translate;
}

export function formatPhotoSize(bytes: number, { locale, translate }: PhotoTextLanguage): string {
  if (bytes >= BYTES_PER_MB) {
    const decimalSign = locale === 'nl' ? ',' : '.';
    const megabytes = (bytes / BYTES_PER_MB).toFixed(MB_DECIMALS).replace('.', decimalSign);
    return translate('photo.review.megabytes', { count: megabytes });
  }
  return translate('photo.review.kilobytes', {
    count: Math.max(1, Math.round(bytes / BYTES_PER_KB)),
  });
}

export function formatFormatLabel(kind: NusukPhotoKind): string {
  return kind === 'pasfoto' ? NUSUK_PASFOTO_RULES.formatLabel : NUSUK_PASSPORT_RULES.formatLabel;
}

export function describePhotoResult(
  kind: NusukPhotoKind,
  result: { width: number; height: number; bytes: number },
  language: PhotoTextLanguage,
): string {
  // The two numbers stay in this order inside Arabic text.
  const size = isolateLeftToRight(`${result.width} × ${result.height}`, language.locale);
  const pixels = language.translate('photo.review.pixels', { size });
  return [pixels, formatPhotoSize(result.bytes, language), formatFormatLabel(kind)].join(' · ');
}

export function toNusukFile(kind: NusukPhotoKind, blob: Blob): File {
  return new File([blob], nusukFileName(kind), { type: blob.type });
}
