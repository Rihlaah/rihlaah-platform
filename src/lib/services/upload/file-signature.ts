/**
 * Magic-byte detection for uploaded files. The client-claimed MIME type is
 * only a hint; the bytes decide whether a file really is a PDF, image or
 * Office document.
 */

export const SIGNATURE_HEADER_LENGTH = 16;

type SignatureFamily = 'pdf' | 'jpeg' | 'png' | 'gif' | 'webp' | 'heic' | 'zip' | 'ole';

const MIME_TYPES_BY_FAMILY: Record<SignatureFamily, readonly string[]> = {
  pdf: ['application/pdf'],
  jpeg: ['image/jpeg', 'image/jpg'],
  png: ['image/png'],
  gif: ['image/gif'],
  webp: ['image/webp'],
  heic: ['image/heic', 'image/heif'],
  // Modern Office files (docx, xlsx) are zip containers; legacy ones (doc, xls) are OLE.
  zip: [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ],
  ole: ['application/msword', 'application/vnd.ms-excel'],
};

const HEIC_BRANDS = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'];
const HEX_RADIX = 16;
const HEX_DIGITS_PER_BYTE = 2;
const FTYP_OFFSET = 4;
const BRAND_OFFSET = 8;
const BRAND_LENGTH = 4;
const WEBP_TAG_OFFSET = 8;

function hexAt(bytes: Uint8Array, offset: number, length: number): string {
  return Array.from(bytes.slice(offset, offset + length), (byte) =>
    byte.toString(HEX_RADIX).padStart(HEX_DIGITS_PER_BYTE, '0'),
  ).join('');
}

function startsWithHex(bytes: Uint8Array, signatureHex: string): boolean {
  return hexAt(bytes, 0, signatureHex.length / HEX_DIGITS_PER_BYTE) === signatureHex;
}

function asciiAt(bytes: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...bytes.slice(offset, offset + length));
}

function isHeic(bytes: Uint8Array): boolean {
  const isFtypBox = asciiAt(bytes, FTYP_OFFSET, BRAND_LENGTH) === 'ftyp';
  return isFtypBox && HEIC_BRANDS.includes(asciiAt(bytes, BRAND_OFFSET, BRAND_LENGTH));
}

function isWebp(bytes: Uint8Array): boolean {
  return (
    asciiAt(bytes, 0, BRAND_LENGTH) === 'RIFF' &&
    asciiAt(bytes, WEBP_TAG_OFFSET, BRAND_LENGTH) === 'WEBP'
  );
}

const SIGNATURE_MATCHERS: ReadonlyArray<[SignatureFamily, (bytes: Uint8Array) => boolean]> = [
  ['pdf', (bytes) => startsWithHex(bytes, '255044462d')],
  ['jpeg', (bytes) => startsWithHex(bytes, 'ffd8ff')],
  ['png', (bytes) => startsWithHex(bytes, '89504e470d0a1a0a')],
  ['gif', (bytes) => asciiAt(bytes, 0, BRAND_LENGTH) === 'GIF8'],
  ['webp', isWebp],
  ['heic', isHeic],
  ['zip', (bytes) => startsWithHex(bytes, '504b0304')],
  ['ole', (bytes) => startsWithHex(bytes, 'd0cf11e0a1b11ae1')],
];

function detectSignatureFamily(header: Uint8Array): SignatureFamily | null {
  const match = SIGNATURE_MATCHERS.find(([, matches]) => matches(header));
  return match ? match[0] : null;
}

/** True when the file's leading bytes are a real format that the allowed MIME types cover. */
export function headerMatchesAllowedTypes(
  header: Uint8Array,
  allowedTypes: readonly string[],
): boolean {
  const family = detectSignatureFamily(header);
  if (!family) {
    return false;
  }
  return MIME_TYPES_BY_FAMILY[family].some((mimeType) => allowedTypes.includes(mimeType));
}
