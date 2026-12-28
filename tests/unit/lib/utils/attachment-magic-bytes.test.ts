import { describe, expect, it } from 'vitest';

import {
  attachmentMatchesContentType,
  decodedBase64Size,
} from '@/lib/utils/attachment-magic-bytes';

// Card #757: the CV of a vacancy form must be what its content type says.

const PDF = 'application/pdf';
const DOC = 'application/msword';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const base64OfHex = (hex: string): string => Buffer.from(hex, 'hex').toString('base64');
const PDF_BYTES = '255044462d31';
const ZIP_BYTES = '504b030400';
const OLE_BYTES = 'd0cf11e0a1b1';
const JPEG_BYTES = 'ffd8ffe0';
const PNG_BYTES = '89504e470d';
const THREE_BYTES = 3;

describe('attachmentMatchesContentType', () => {
  it.each([
    [PDF, PDF_BYTES],
    [DOCX, ZIP_BYTES],
    [DOC, OLE_BYTES],
    ['image/jpeg', JPEG_BYTES],
    ['image/png', PNG_BYTES],
  ])('accepts the signature of %s', (contentType, bytes) => {
    expect(attachmentMatchesContentType(contentType, base64OfHex(bytes))).toBe(true);
  });

  it.each([
    [PDF, PNG_BYTES],
    [DOCX, PDF_BYTES],
    ['image/png', JPEG_BYTES],
    [DOC, ZIP_BYTES],
  ])('refuses %s with the bytes of another type', (contentType, bytes) => {
    expect(attachmentMatchesContentType(contentType, base64OfHex(bytes))).toBe(false);
  });

  it('refuses an unknown content type and empty content', () => {
    expect(attachmentMatchesContentType('text/html', base64OfHex(PDF_BYTES))).toBe(false);
    expect(attachmentMatchesContentType(PDF, '')).toBe(false);
  });
});

describe('decodedBase64Size', () => {
  it.each([
    ['', 0],
    ['QQ==', 1],
    ['QUI=', 2],
    ['QUJD', THREE_BYTES],
  ])('counts the bytes of %j', (encoded, size) => {
    expect(decodedBase64Size(encoded)).toBe(size);
  });
});
