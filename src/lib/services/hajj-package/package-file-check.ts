import {
  NUSUK_PASFOTO_RULES,
  NUSUK_PASSPORT_RULES,
  NUSUK_TOO_HEAVY_MESSAGE,
  type NusukPhotoKind,
} from '@/lib/hajj-photo/nusuk-photo-rules';
import { validateNusukUpload } from '@/lib/hajj-photo/validate-nusuk-upload';
import { startsAsPng } from '@/lib/passport-photo/png-dimensions';
import { MAX_ROUTE_UPLOAD_BYTES } from '@/lib/utils/prepare-upload-file';

import { accepted, refused } from './package-outcome';

import type { HajjPackageOutcome } from './package-outcome';
import type { HajjPackageUploadKind } from '@/lib/validations/hajj-package-requests.schema';

// Card #768: a file is judged by its size and its first bytes, never by the name or type the browser
// sent. Passport copy and photo follow the Nusuk rules of the public pre-registration.

export interface CheckedUpload {
  bytes: Uint8Array<ArrayBuffer>;
  extension: string;
  mimeType: string;
}

const NUSUK_FORMATS = {
  passport: { extension: 'jpg', rules: NUSUK_PASSPORT_RULES },
  pasfoto: { extension: 'png', rules: NUSUK_PASFOTO_RULES },
};

/* eslint-disable no-magic-numbers -- file signature bytes */
const CONFIRMATION_FORMATS = [
  { magic: [0x25, 0x50, 0x44, 0x46], extension: 'pdf', mimeType: 'application/pdf' },
  { magic: [0xff, 0xd8, 0xff], extension: 'jpg', mimeType: 'image/jpeg' },
];
/* eslint-enable no-magic-numbers */
const PNG_FORMAT = { extension: 'png', mimeType: 'image/png' };

function fileRefusal(reason: 'fileInvalid' | 'confirmationType' | 'confirmationSize') {
  return { code: 'INVALID' as const, reason, field: 'file' };
}

async function bytesOf(file: File): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await file.arrayBuffer());
}

function confirmationFormat(bytes: Uint8Array) {
  if (startsAsPng(bytes)) {
    return PNG_FORMAT;
  }
  return CONFIRMATION_FORMATS.find(({ magic }) =>
    magic.every((value, index) => bytes[index] === value),
  );
}

async function checkConfirmation(file: File): Promise<HajjPackageOutcome<CheckedUpload>> {
  if (file.size > MAX_ROUTE_UPLOAD_BYTES) {
    return refused(fileRefusal('confirmationSize'));
  }
  const bytes = await bytesOf(file);
  const format = confirmationFormat(bytes);
  return format
    ? accepted({ bytes, extension: format.extension, mimeType: format.mimeType })
    : refused(fileRefusal('confirmationType'));
}

async function checkNusukPhoto(
  kind: NusukPhotoKind,
  file: File,
): Promise<HajjPackageOutcome<CheckedUpload>> {
  const { extension, rules } = NUSUK_FORMATS[kind];
  if (file.size > rules.maxBytes) {
    return refused({ ...fileRefusal('fileInvalid'), nusukMessage: NUSUK_TOO_HEAVY_MESSAGE });
  }
  const bytes = await bytesOf(file);
  const check = validateNusukUpload(kind, bytes);
  return check.ok
    ? accepted({ bytes, extension, mimeType: rules.mimeType })
    : refused({ ...fileRefusal('fileInvalid'), nusukMessage: check.message });
}

export function checkPackageUpload(
  kind: HajjPackageUploadKind,
  file: File,
): Promise<HajjPackageOutcome<CheckedUpload>> {
  return kind === 'nusuk_confirmation' ? checkConfirmation(file) : checkNusukPhoto(kind, file);
}
