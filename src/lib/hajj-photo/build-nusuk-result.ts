// Card #683: crop rectangle in, finished Nusuk photo out: the encoded file, a preview URL and, for the
// pasfoto, the background warning. The one place where the browser pieces come together.

import { checkPasfotoBackground } from './background-check';
import { toNusukFile } from './describe-photo-result';
import { encodeNusukPasfoto } from './encode-nusuk-pasfoto';
import { encodeNusukPassport } from './encode-nusuk-passport';
import { readBlobPixels } from './read-blob-pixels';

import type { NusukPhotoKind } from './nusuk-photo-rules';
import type { PassportPhotoSource } from '@/lib/passport-photo/load-passport-photo-source';
import type { TargetCropRect } from '@/lib/passport-photo/target-crop-geometry';

export interface NusukPhotoResult {
  file: File;
  width: number;
  height: number;
  previewUrl: string;
  backgroundWarning: string | null;
}

async function backgroundWarningFor(kind: NusukPhotoKind, blob: Blob): Promise<string | null> {
  if (kind !== 'pasfoto') {
    return null;
  }
  try {
    return checkPasfotoBackground(await readBlobPixels(blob)).warning;
  } catch {
    return null; // the check is a courtesy; it never blocks the photo
  }
}

/** Encodes the crop for this kind, or throws a TargetPhotoEncodingError. */
export async function buildNusukResult(input: {
  kind: NusukPhotoKind;
  source: PassportPhotoSource;
  rect: TargetCropRect;
}): Promise<NusukPhotoResult> {
  const { kind, source, rect } = input;
  const encode = kind === 'pasfoto' ? encodeNusukPasfoto : encodeNusukPassport;
  const encoded = await encode({ source: source.image, rect });
  return {
    file: toNusukFile(kind, encoded.blob),
    width: encoded.width,
    height: encoded.height,
    previewUrl: URL.createObjectURL(encoded.blob),
    backgroundWarning: await backgroundWarningFor(kind, encoded.blob),
  };
}
