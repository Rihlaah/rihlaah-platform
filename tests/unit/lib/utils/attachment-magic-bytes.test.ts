import { describe, expect, it } from 'vitest';

import {
  attachmentMatchesContentType,
  decodedBase64Size,
} from '@/lib/utils/attachment-magic-bytes';

// Card #757: the CV of a vacancy form must be what its content type says.

const PDF = 'application/pdf';
const DOC = 'application/msword';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const base64Of = (bytes: number[]): string => Buffer.from(bytes).toString('base64');
const PDF_BYTES = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31];
const ZIP_BYTES = [0x50, 0x4b, 0x03, 0x04, 0x00];
const OLE_BYTES = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1];
const JPEG_BYTES = [0xff, 0xd8, 0xff, 0xe0];
const PNG_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d];

describe('attachmentMatchesContentType', () => {
  it.each([
    [PDF, PDF_BYTES],
    [DOCX, ZIP_BYTES],
    [DOC, OLE_BYTES],
    ['image/jpeg', JPEG_BYTES],
    ['image/png', PNG_BYTES],
  ])('accepts the signature of %s', (contentType, bytes) => {
    expect(attachmentMatchesContentType(contentType, base64Of(bytes))).toBe(true);
  });

  it.each([
    [PDF, PNG_BYTES],
    [DOCX, PDF_BYTES],
    ['image/png', JPEG_BYTES],
    [DOC, ZIP_BYTES],
  ])('refuses %s with the bytes of another type', (contentType, bytes) => {
    expect(attachmentMatchesContentType(contentType, base64Of(bytes))).toBe(false);
  });

  it('refuses an unknown content type and empty content', () => {
    expect(attachmentMatchesContentType('text/html', base64Of(PDF_BYTES))).toBe(false);
    expect(attachmentMatchesContentType(PDF, '')).toBe(false);
  });
});

describe('decodedBase64Size', () => {
  it.each([
    ['', 0],
    ['QQ==', 1],
    ['QUI=', 2],
    ['QUJD', 3],
  ])('counts the bytes of %j', (encoded, size) => {
    expect(decodedBase64Size(encoded)).toBe(size);
  });
});
