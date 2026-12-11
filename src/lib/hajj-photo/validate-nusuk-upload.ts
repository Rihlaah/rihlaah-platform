// Card #683: the server-side twin of the browser tool. Pure and DOM-free: it works on the raw bytes of
// an upload, so the upload route can re-check what the browser already produced.

import { readJpegDimensions } from '@/lib/passport-photo/jpeg-dimensions';
import { readPngDimensions, startsAsPng } from '@/lib/passport-photo/png-dimensions';

import {
  NUSUK_PASFOTO_RULES,
  NUSUK_PASFOTO_WRONG_SIZE_MESSAGE,
  NUSUK_PASSPORT_RULES,
  NUSUK_PASSPORT_TOO_LARGE_DIMENSIONS_MESSAGE,
  NUSUK_PDF_MESSAGE,
  NUSUK_TOO_HEAVY_MESSAGE,
  NUSUK_UNREADABLE_MESSAGE,
  NUSUK_UNSUPPORTED_TYPE_MESSAGE,
  NUSUK_WRONG_FORMAT_MESSAGE,
} from './nusuk-photo-rules';

import type { NusukPhotoKind } from './nusuk-photo-rules';
import type { ImageDimensions } from '@/lib/passport-photo/jpeg-dimensions';

export type NusukUploadErrorCode =
  'pdf' | 'unsupported_type' | 'wrong_format' | 'unreadable' | 'wrong_dimensions' | 'too_large';

export type NusukUploadResult =
  | { ok: true; width: number; height: number }
  | { ok: false; code: NusukUploadErrorCode; message: string };

/* eslint-disable no-magic-numbers -- file signature bytes */
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46]; // %PDF
const JPEG_MAGIC = [0xff, 0xd8, 0xff];
/* eslint-enable no-magic-numbers */

function startsWith(bytes: Uint8Array, magic: number[]): boolean {
  return bytes.length >= magic.length && magic.every((value, index) => bytes[index] === value);
}

function fail(code: NusukUploadErrorCode, message: string): NusukUploadResult {
  return { ok: false, code, message };
}

function checkFormat(kind: NusukPhotoKind, bytes: Uint8Array): NusukUploadResult | null {
  if (startsWith(bytes, PDF_MAGIC)) {
    return fail('pdf', NUSUK_PDF_MESSAGE);
  }
  const isPng = startsAsPng(bytes);
  const isJpeg = startsWith(bytes, JPEG_MAGIC);
  if (!isPng && !isJpeg) {
    return fail('unsupported_type', NUSUK_UNSUPPORTED_TYPE_MESSAGE);
  }
  const expectsPng = kind === 'pasfoto';
  return isPng === expectsPng ? null : fail('wrong_format', NUSUK_WRONG_FORMAT_MESSAGE[kind]);
}

function readDimensions(kind: NusukPhotoKind, bytes: Uint8Array): ImageDimensions | null {
  return kind === 'pasfoto' ? readPngDimensions(bytes) : readJpegDimensions(bytes);
}

function checkDimensions(kind: NusukPhotoKind, size: ImageDimensions): NusukUploadResult | null {
  if (kind === 'pasfoto') {
    const isExact =
      size.width === NUSUK_PASFOTO_RULES.width && size.height === NUSUK_PASFOTO_RULES.height;
    return isExact ? null : fail('wrong_dimensions', NUSUK_PASFOTO_WRONG_SIZE_MESSAGE);
  }
  const isSmallEnough = Math.max(size.width, size.height) <= NUSUK_PASSPORT_RULES.maxLongSide;
  return isSmallEnough
    ? null
    : fail('wrong_dimensions', NUSUK_PASSPORT_TOO_LARGE_DIMENSIONS_MESSAGE);
}

function maxBytesFor(kind: NusukPhotoKind): number {
  return kind === 'pasfoto' ? NUSUK_PASFOTO_RULES.maxBytes : NUSUK_PASSPORT_RULES.maxBytes;
}

/** Checks magic bytes, header dimensions and size of an upload against the Nusuk rules. */
export function validateNusukUpload(kind: NusukPhotoKind, bytes: Uint8Array): NusukUploadResult {
  const formatError = checkFormat(kind, bytes);
  if (formatError) {
    return formatError;
  }
  const size = readDimensions(kind, bytes);
  if (!size) {
    return fail('unreadable', NUSUK_UNREADABLE_MESSAGE);
  }
  const dimensionError = checkDimensions(kind, size);
  if (dimensionError) {
    return dimensionError;
  }
  if (bytes.length > maxBytesFor(kind)) {
    return fail('too_large', NUSUK_TOO_HEAVY_MESSAGE);
  }
  return { ok: true, width: size.width, height: size.height };
}
