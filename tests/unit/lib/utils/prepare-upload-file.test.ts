import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  HEIC_CONVERSION_FAILED_MESSAGE,
  HeicConversionError,
  isHeicFile,
  prepareUploadFile,
  toJpegFileName,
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
