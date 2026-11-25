/* eslint-disable no-magic-numbers -- literal pixel sizes, byte sizes and JPEG bytes are the test fixtures */
import { describe, expect, it } from 'vitest';

import { readJpegDimensions } from '@/lib/passport-photo/jpeg-dimensions';
import {
  passportPhotoRejection,
  validatePassportPhotoFile,
} from '@/lib/passport-photo/validate-passport-photo';

import { KB, syntheticJpeg } from './jpeg-fixture';

function fileOf(bytes: Uint8Array<ArrayBuffer>, type: string): File {
  return new File([bytes], 'pasfoto.jpg', { type });
}

describe('readJpegDimensions', () => {
  it('reads the frame size of a JPEG', () => {
    expect(readJpegDimensions(syntheticJpeg(200, 200, 64))).toEqual({ width: 200, height: 200 });
    expect(readJpegDimensions(syntheticJpeg(1024, 768, 64))).toEqual({ width: 1024, height: 768 });
  });

  it('returns null for bytes that are not a JPEG', () => {
    expect(readJpegDimensions(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]))).toBeNull();
  });
});

describe('passportPhotoRejection', () => {
  it('accepts a 200 x 200 JPEG between 5 and 100 KB', () => {
    expect(passportPhotoRejection(syntheticJpeg(200, 200, 30 * KB), 'image/jpeg')).toBeNull();
  });

  it('refuses another file type', () => {
    expect(passportPhotoRejection(syntheticJpeg(200, 200, 30 * KB), 'image/png')).toBe('not_jpeg');
  });

  it('refuses a JPEG of the wrong size', () => {
    expect(passportPhotoRejection(syntheticJpeg(400, 400, 30 * KB), 'image/jpeg')).toBe(
      'wrong_dimensions',
    );
  });

  it('refuses a file under 5 KB or over 100 KB', () => {
    expect(passportPhotoRejection(syntheticJpeg(200, 200, 4 * KB), 'image/jpeg')).toBe('too_small');
    expect(passportPhotoRejection(syntheticJpeg(200, 200, 101 * KB), 'image/jpeg')).toBe(
      'too_large',
    );
  });
});

describe('validatePassportPhotoFile', () => {
  it('answers a Dutch message for a wrong file and null for a valid one', async () => {
    await expect(
      validatePassportPhotoFile(fileOf(syntheticJpeg(300, 300, 30 * KB), 'image/jpeg')),
    ).resolves.toBe('Een pasfoto moet precies 200 x 200 pixels zijn.');
    await expect(
      validatePassportPhotoFile(fileOf(syntheticJpeg(200, 200, 30 * KB), 'image/jpeg')),
    ).resolves.toBeNull();
  });
});
