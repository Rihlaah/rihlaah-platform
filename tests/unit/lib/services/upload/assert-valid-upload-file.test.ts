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

const DEFAULT_PADDED_LENGTH = 64;

function fileFromBytes(bytes: Uint8Array<ArrayBuffer>, type: string, name = 'bestand'): File {
  return new File([bytes], name, { type });
}

/** Builds file content that starts with the given hex signature, zero padded to a length. */
function padded(
  signatureHex: string,
  totalLength = DEFAULT_PADDED_LENGTH,
): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(totalLength);
  const signature = Buffer.from(signatureHex, 'hex');
  bytes.set(signature);
  return bytes;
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
    const error = await rejectionOf(fileFromBytes(new Uint8Array(0), 'application/pdf'));

    expect(error).toBeInstanceOf(UploadValidationError);
    expect((error as Error).message).toBe('Het bestand is leeg');
  });

  it('refuses a claimed PDF whose bytes are an executable', async () => {
    const error = await rejectionOf(fileFromBytes(padded('4d5a'), 'application/pdf'));

    expect(error).toBeInstanceOf(UploadValidationError);
    expect((error as Error).message).toBe(
      'Het bestand is geen geldig PDF-, afbeeldings- of Office-bestand',
    );
  });

  it('refuses a wrong claimed type with the configured type message', async () => {
    const error = await rejectionOf(fileFromBytes(padded('6869'), 'text/plain'));

    expect((error as Error).message).toBe(DOCUMENT_CONFIG.typeErrorMessage);
  });

  it('refuses a claimed PNG whose bytes are a PDF', async () => {
    const pdfBytes = padded('255044462d');

    const error = await rejectionOf(fileFromBytes(pdfBytes, 'image/png'), IMAGE_CONFIG);

    expect(error).toBeInstanceOf(UploadValidationError);
  });

  it.each([
    ['PDF', '255044462d', 'application/pdf'],
    ['JPEG', 'ffd8ffe0', 'image/jpeg'],
    ['PNG', '89504e470d0a1a0a', 'image/png'],
    ['WebP', '524946460000000057454250', 'image/webp'],
    [
      'docx (zip container)',
      '504b0304',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    ['legacy doc (OLE container)', 'd0cf11e0a1b11ae1', 'application/msword'],
  ])('accepts a real %s', async (_label, signature, type) => {
    await expect(
      assertValidUploadFile(fileFromBytes(padded(signature), type), DOCUMENT_CONFIG),
    ).resolves.toBeUndefined();
  });

  it('accepts HEIC bytes when the configuration allows image/heic', async () => {
    const heicBytes = padded('000000186674797068656963');
    const config = { ...DOCUMENT_CONFIG, allowedTypes: ['image/heic'] };

    await expect(
      assertValidUploadFile(fileFromBytes(heicBytes, 'image/heic'), config),
    ).resolves.toBeUndefined();
  });

  it('refuses a file over the size limit', async () => {
    const oversized = fileFromBytes(padded('255044462d', FIVE_MB + 1), 'application/pdf');

    const error = await rejectionOf(oversized);

    expect((error as Error).message).toBe(DOCUMENT_CONFIG.sizeErrorMessage);
  });
});
