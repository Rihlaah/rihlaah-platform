import { PASSPORT_PHOTO_SOURCE_TOO_LARGE_MESSAGE } from '@/lib/passport-photo/passport-photo-rules';
import { HEIC_CONVERSION_FAILED_MESSAGE } from '@/lib/utils/prepare-upload-file';

import {
  NUSUK_BACKGROUND_WARNING,
  NUSUK_ENCODING_FAILED_MESSAGE,
  NUSUK_PASFOTO_MIN_SOURCE,
  NUSUK_PASFOTO_RULES,
  NUSUK_PASFOTO_TOO_SMALL_MESSAGE,
  NUSUK_PASFOTO_WRONG_SIZE_MESSAGE,
  NUSUK_PASSPORT_MIN_SOURCE,
  NUSUK_PASSPORT_RULES,
  NUSUK_PASSPORT_TOO_LARGE_DIMENSIONS_MESSAGE,
  NUSUK_PASSPORT_TOO_SMALL_MESSAGE,
  NUSUK_PDF_MESSAGE,
  NUSUK_TOO_HEAVY_MESSAGE,
  NUSUK_UNREADABLE_MESSAGE,
  NUSUK_UNSUPPORTED_TYPE_MESSAGE,
  NUSUK_WRONG_FORMAT_MESSAGE,
} from './nusuk-photo-rules';

import type { Translate } from '@/lib/i18n/translate';

// Card #703: the Nusuk refusals and warnings are plain Dutch constants (the browser tool, the server
// validator and their tests compare with them). A screen or an API answer shows them in the reader's
// language through translateNusukMessage; a text that is not one of them is returned unchanged.

interface NusukMessage {
  dutch: string;
  /** Key below `hajj.public.nusuk.messages`. */
  key: string;
  values?: Record<string, number>;
}

export const NUSUK_MESSAGES: readonly NusukMessage[] = [
  { dutch: NUSUK_PDF_MESSAGE, key: 'pdf' },
  // Refusals of the shared photo loader that the Nusuk tool passes on.
  { dutch: PASSPORT_PHOTO_SOURCE_TOO_LARGE_MESSAGE, key: 'sourceTooLarge' },
  { dutch: HEIC_CONVERSION_FAILED_MESSAGE, key: 'heicFailed' },
  { dutch: NUSUK_BACKGROUND_WARNING, key: 'backgroundWarning' },
  { dutch: NUSUK_UNSUPPORTED_TYPE_MESSAGE, key: 'unsupportedType' },
  { dutch: NUSUK_UNREADABLE_MESSAGE, key: 'unreadable' },
  { dutch: NUSUK_ENCODING_FAILED_MESSAGE, key: 'encodingFailed' },
  { dutch: NUSUK_TOO_HEAVY_MESSAGE, key: 'tooHeavy' },
  { dutch: NUSUK_WRONG_FORMAT_MESSAGE.pasfoto, key: 'wrongFormatPasfoto' },
  { dutch: NUSUK_WRONG_FORMAT_MESSAGE.passport, key: 'wrongFormatPassport' },
  {
    dutch: NUSUK_PASFOTO_TOO_SMALL_MESSAGE,
    key: 'pasfotoTooSmall',
    values: NUSUK_PASFOTO_MIN_SOURCE,
  },
  {
    dutch: NUSUK_PASSPORT_TOO_SMALL_MESSAGE,
    key: 'passportTooSmall',
    values: NUSUK_PASSPORT_MIN_SOURCE,
  },
  {
    dutch: NUSUK_PASFOTO_WRONG_SIZE_MESSAGE,
    key: 'pasfotoWrongSize',
    values: { width: NUSUK_PASFOTO_RULES.width, height: NUSUK_PASFOTO_RULES.height },
  },
  {
    dutch: NUSUK_PASSPORT_TOO_LARGE_DIMENSIONS_MESSAGE,
    key: 'passportTooLarge',
    values: { maxLongSide: NUSUK_PASSPORT_RULES.maxLongSide },
  },
];

/** `translate` reads the `hajj.public` namespace. */
export function translateNusukMessage(message: string, translate: Translate): string {
  const known = NUSUK_MESSAGES.find((candidate) => candidate.dutch === message);
  return known ? translate(`nusuk.messages.${known.key}`, known.values) : message;
}
