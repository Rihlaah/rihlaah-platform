// Card #683: the "Controle" line ("480 × 640 px · 312 kB · PNG") and the file handed to the caller.

import { NUSUK_PASFOTO_RULES, NUSUK_PASSPORT_RULES, nusukFileName } from './nusuk-photo-rules';

import type { NusukPhotoKind } from './nusuk-photo-rules';

const BYTES_PER_KB = 1024;
const BYTES_PER_MB = BYTES_PER_KB * BYTES_PER_KB;
const MB_DECIMALS = 2;

export function formatPhotoSize(bytes: number): string {
  if (bytes >= BYTES_PER_MB) {
    return `${(bytes / BYTES_PER_MB).toFixed(MB_DECIMALS).replace('.', ',')} MB`;
  }
  return `${Math.max(1, Math.round(bytes / BYTES_PER_KB))} kB`;
}

export function formatFormatLabel(kind: NusukPhotoKind): string {
  return kind === 'pasfoto' ? NUSUK_PASFOTO_RULES.formatLabel : NUSUK_PASSPORT_RULES.formatLabel;
}

export function describePhotoResult(
  kind: NusukPhotoKind,
  result: { width: number; height: number; bytes: number },
): string {
  const pixels = `${result.width} × ${result.height} px`;
  return [pixels, formatPhotoSize(result.bytes), formatFormatLabel(kind)].join(' · ');
}

export function toNusukFile(kind: NusukPhotoKind, blob: Blob): File {
  return new File([blob], nusukFileName(kind), { type: blob.type });
}
