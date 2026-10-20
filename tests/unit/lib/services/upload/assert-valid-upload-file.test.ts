import { describe, expect, it } from 'vitest';

import {
  assertValidUploadFile,
  DOCUMENT_TYPES,
  FIVE_MB,
  IMAGE_TYPES,
  UploadValidationError,
} from '@/lib/services/upload/file-upload-service';

import type { FileValidationConfig } from '@/lib/services/upload/file-upload-service';

const DOCUMENT_CONFIG: FileValidationConfig = {
  allowedTypes: DOCUMENT_TYPES,
  maxSizeBytes: FIVE_MB,
  typeErrorMessage: 'Alleen PDF, afbeeldingen, Word en Excel bestanden zijn toegestaan',
  sizeErrorMessage: 'Bestand is te groot',
};
const IMAGE_CONFIG: FileValidationConfig = { ...DOCUMENT_CONFIG, allowedTypes: IMAGE_TYPES };

function fileFromBytes(bytes: number[], type: string, name = 'bestand'): File {
  return new File([new Uint8Array(bytes)], name, { type });
}

function padded(signature: number[], totalLength = 64): number[] {
  return [...signature, ...new Array(totalLength - signature.length).fill(0)];
}

async function rejectionOf(
  file: File,
  config: FileValidationConfig = DOCUMENT_CONFIG,
): Promise<unknown> {
  return assertValidUploadFile(file, config).then(
    () => null,
    (error: unknown) => error,
  );
}

describe('assertValidUploadFile', () => {
  it('refuses an empty file with the empty-file message', async () => {
    const error = await rejectionOf(fileFromBytes([], 'application/pdf'));

    expect(error).toBeInstanceOf(UploadValidationError);
    expect((error as Error).message).toBe('Het bestand is leeg');
  });

  it('refuses a claimed PDF whose bytes are an executable', async () => {
    const error = await rejectionOf(fileFromBytes(padded([0x4d, 0x5a]), 'application/pdf'));

    expect(error).toBeInstanceOf(UploadValidationError);
    expect((error as Error).message).toBe(
      'Het bestand is geen geldig PDF-, afbeeldings- of Office-bestand',
    );
  });

  it('refuses a wrong claimed type with the configured type message', async () => {
    const error = await rejectionOf(fileFromBytes(padded([0x68, 0x69]), 'text/plain'));

    expect((error as Error).message).toBe(DOCUMENT_CONFIG.typeErrorMessage);
  });

  it('refuses a claimed PNG whose bytes are a PDF', async () => {
    const pdfBytes = padded([0x25, 0x50, 0x44, 0x46, 0x2d]);

    const error = await rejectionOf(fileFromBytes(pdfBytes, 'image/png'), IMAGE_CONFIG);

    expect(error).toBeInstanceOf(UploadValidationError);
  });

  it.each([
    ['PDF', [0x25, 0x50, 0x44, 0x46, 0x2d], 'application/pdf'],
    ['JPEG', [0xff, 0xd8, 0xff, 0xe0], 'image/jpeg'],
    ['PNG', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'image/png'],
    ['WebP', [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50], 'image/webp'],
    [
      'docx (zip container)',
      [0x50, 0x4b, 0x03, 0x04],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    [
      'legacy doc (OLE container)',
      [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1],
      'application/msword',
    ],
  ])('accepts a real %s', async (_label, signature, type) => {
    await expect(
      assertValidUploadFile(fileFromBytes(padded(signature), type), DOCUMENT_CONFIG),
    ).resolves.toBeUndefined();
  });

  it('accepts HEIC bytes when the configuration allows image/heic', async () => {
    const heicBytes = padded([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]);
    const config = { ...DOCUMENT_CONFIG, allowedTypes: ['image/heic'] };

    await expect(
      assertValidUploadFile(fileFromBytes(heicBytes, 'image/heic'), config),
    ).resolves.toBeUndefined();
  });

  it('refuses a file over the size limit', async () => {
    const oversized = fileFromBytes(
      padded([0x25, 0x50, 0x44, 0x46, 0x2d], FIVE_MB + 1),
      'application/pdf',
    );

    const error = await rejectionOf(oversized);

    expect((error as Error).message).toBe(DOCUMENT_CONFIG.sizeErrorMessage);
  });
});
