/* eslint-disable no-magic-numbers -- literal quality steps and megabyte sizes are the test fixtures */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  HEIC_CONVERSION_FAILED_MESSAGE,
  HeicConversionError,
  isHeicFile,
  MAX_ROUTE_UPLOAD_BYTES,
  pickPreparedFile,
  prepareUploadFile,
  toJpegFileName,
  tryPrepareUploadFile,
  validateUploadSize,
} from '@/lib/utils/prepare-upload-file';

const heicToMock = vi.fn();
vi.mock('heic-to/csp', () => ({ heicTo: (...args: unknown[]) => heicToMock(...args) }));

function fileOf(name: string, type: string): File {
  return new File(['bytes'], name, { type });
}

beforeEach(() => {
  heicToMock.mockReset();
});

describe('isHeicFile', () => {
  it.each([
    ['IMG_1.heic', 'image/heic'],
    ['IMG_2.HEIF', 'image/heif'],
    ['IMG_3.heic', ''],
    ['IMG_4.jpg', 'image/heic'],
  ])('recognises %s (%s)', (name, type) => {
    expect(isHeicFile(fileOf(name, type))).toBe(true);
  });

  it.each([
    ['scan.pdf', 'application/pdf'],
    ['photo.jpg', 'image/jpeg'],
    ['photo.png', 'image/png'],
  ])('leaves %s alone', (name, type) => {
    expect(isHeicFile(fileOf(name, type))).toBe(false);
  });
});

describe('toJpegFileName', () => {
  it('swaps the extension', () => {
    expect(toJpegFileName('IMG_0001.HEIC')).toBe('IMG_0001.jpg');
  });
});

describe('prepareUploadFile', () => {
  it('returns non-HEIC files untouched without loading the converter', async () => {
    const pdf = fileOf('scan.pdf', 'application/pdf');

    expect(await prepareUploadFile(pdf)).toBe(pdf);
    expect(heicToMock).not.toHaveBeenCalled();
  });

  it('converts a HEIC file to a JPEG file with a .jpg name', async () => {
    heicToMock.mockResolvedValue(new Blob(['jpeg-bytes'], { type: 'image/jpeg' }));

    const result = await prepareUploadFile(fileOf('IMG_0001.heic', 'image/heic'));

    expect(result.name).toBe('IMG_0001.jpg');
    expect(result.type).toBe('image/jpeg');
    expect(heicToMock).toHaveBeenCalledWith(expect.objectContaining({ type: 'image/jpeg' }));
  });

  it('raises a Dutch error when the conversion fails', async () => {
    heicToMock.mockRejectedValue(new Error('ERR_LIBHEIF format not supported'));

    const attempt = prepareUploadFile(fileOf('IMG_0001.heic', 'image/heic'));

    await expect(attempt).rejects.toBeInstanceOf(HeicConversionError);
    await expect(attempt).rejects.toThrow(HEIC_CONVERSION_FAILED_MESSAGE);
  });
});

function blobOfSize(size: number): Blob {
  return new Blob([new Uint8Array(size)], { type: 'image/jpeg' });
}

describe('prepareUploadFile quality steps', () => {
  it('stops at the first quality whose JPEG fits the upload limit', async () => {
    heicToMock
      .mockResolvedValueOnce(blobOfSize(MAX_ROUTE_UPLOAD_BYTES + 1))
      .mockResolvedValueOnce(blobOfSize(MAX_ROUTE_UPLOAD_BYTES));

    const result = await prepareUploadFile(fileOf('IMG.heic', 'image/heic'));

    expect(result.size).toBe(MAX_ROUTE_UPLOAD_BYTES);
    expect(heicToMock).toHaveBeenCalledTimes(2);
    expect(
      heicToMock.mock.calls.map(([options]) => (options as { quality: number }).quality),
    ).toEqual([0.9, 0.75]);
  });

  it('returns the smallest JPEG when none fits, so the size check can report it', async () => {
    const sizes = [9, 8, 6, 7].map((megabytes) => megabytes * 1024 * 1024);
    for (const size of sizes) {
      heicToMock.mockResolvedValueOnce(blobOfSize(size));
    }

    const result = await prepareUploadFile(fileOf('IMG.heic', 'image/heic'));

    expect(heicToMock).toHaveBeenCalledTimes(4);
    expect(result.size).toBe(6 * 1024 * 1024);
    expect(validateUploadSize(result)).toBe('Bestand is te groot. Maximum 4 MB toegestaan');
  });
});

describe('validateUploadSize', () => {
  it('accepts a file at the limit', () => {
    const file = new File([new Uint8Array(MAX_ROUTE_UPLOAD_BYTES)], 'a.pdf');
    expect(validateUploadSize(file)).toBeNull();
  });

  it('refuses a file over the limit with a Dutch message', () => {
    const file = new File([new Uint8Array(MAX_ROUTE_UPLOAD_BYTES + 1)], 'a.pdf');
    expect(validateUploadSize(file)).toBe('Bestand is te groot. Maximum 4 MB toegestaan');
  });
});

describe('tryPrepareUploadFile', () => {
  it('returns the prepared file without an error', async () => {
    const pdf = fileOf('scan.pdf', 'application/pdf');

    expect(await tryPrepareUploadFile(pdf)).toEqual({ file: pdf, error: null });
  });

  it('returns the Dutch message instead of throwing when conversion fails', async () => {
    heicToMock.mockRejectedValue(new Error('boom'));

    expect(await tryPrepareUploadFile(fileOf('IMG.heic', 'image/heic'))).toEqual({
      file: null,
      error: HEIC_CONVERSION_FAILED_MESSAGE,
    });
  });
});

describe('pickPreparedFile', () => {
  it('returns null without reporting when no file is picked', async () => {
    const onError = vi.fn();

    expect(await pickPreparedFile({ files: null }, onError)).toBeNull();
    expect(onError).not.toHaveBeenCalled();
  });

  it('reports the Dutch message and returns null when conversion fails', async () => {
    heicToMock.mockRejectedValue(new Error('boom'));
    const onError = vi.fn();
    const files = [fileOf('IMG.heic', 'image/heic')] as unknown as FileList;

    expect(await pickPreparedFile({ files }, onError)).toBeNull();
    expect(onError).toHaveBeenCalledWith(HEIC_CONVERSION_FAILED_MESSAGE);
  });
});
