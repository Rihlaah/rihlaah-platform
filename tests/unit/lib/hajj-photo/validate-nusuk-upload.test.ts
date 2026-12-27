/* eslint-disable no-magic-numbers -- pixel sizes and byte sizes are the fixtures */
import { describe, expect, it } from 'vitest';

import { validateNusukUpload } from '@/lib/hajj-photo/validate-nusuk-upload';

import { fakeJpeg, fakePdf, fakePng } from './fixtures';

const ONE_MIB = 1024 * 1024;

describe('validateNusukUpload pasfoto', () => {
  it('accepts a 480 x 640 PNG under 1 MB', () => {
    expect(validateNusukUpload('pasfoto', fakePng(480, 640, 300_000))).toEqual({
      ok: true,
      width: 480,
      height: 640,
    });
  });

  it('accepts exactly 1 MiB and refuses one byte more', () => {
    expect(validateNusukUpload('pasfoto', fakePng(480, 640, ONE_MIB)).ok).toBe(true);
    const result = validateNusukUpload('pasfoto', fakePng(480, 640, ONE_MIB + 1));
    expect(result).toMatchObject({ ok: false, code: 'too_large' });
  });

  it.each([
    [481, 640],
    [480, 641],
    [640, 480],
    [200, 200],
  ])('refuses a %i x %i PNG', (width, height) => {
    expect(validateNusukUpload('pasfoto', fakePng(width, height))).toMatchObject({
      ok: false,
      code: 'wrong_dimensions',
    });
  });

  it('refuses a JPEG with a format message', () => {
    expect(validateNusukUpload('pasfoto', fakeJpeg(480, 640))).toMatchObject({
      ok: false,
      code: 'wrong_format',
    });
  });
});

describe('validateNusukUpload passport', () => {
  it('accepts a JPEG with a longest side of 1200 px', () => {
    expect(validateNusukUpload('passport', fakeJpeg(1200, 850, 200_000))).toEqual({
      ok: true,
      width: 1200,
      height: 850,
    });
  });

  it('refuses a longest side over 1200 px, also when it is the height', () => {
    expect(validateNusukUpload('passport', fakeJpeg(1201, 800))).toMatchObject({
      code: 'wrong_dimensions',
    });
    expect(validateNusukUpload('passport', fakeJpeg(800, 1300))).toMatchObject({
      code: 'wrong_dimensions',
    });
  });

  it('refuses a PNG and an oversized JPEG', () => {
    expect(validateNusukUpload('passport', fakePng(800, 600))).toMatchObject({
      code: 'wrong_format',
    });
    expect(validateNusukUpload('passport', fakeJpeg(800, 600, ONE_MIB + 1))).toMatchObject({
      code: 'too_large',
    });
  });
});

describe('validateNusukUpload for any kind', () => {
  it.each(['pasfoto', 'passport'] as const)(
    'refuses a PDF for %s with the Nusuk message',
    (kind) => {
      expect(validateNusukUpload(kind, fakePdf())).toEqual({
        ok: false,
        code: 'pdf',
        message: 'Een pdf werkt niet bij Nusuk. Maak een foto van je paspoort.',
      });
    },
  );

  it('refuses unknown bytes, empty input and truncated headers', () => {
    expect(validateNusukUpload('pasfoto', new TextEncoder().encode('GIF89a....'))).toMatchObject({
      code: 'unsupported_type',
    });
    expect(validateNusukUpload('passport', new Uint8Array())).toMatchObject({
      code: 'unsupported_type',
    });
    expect(validateNusukUpload('pasfoto', fakePng(480, 640).slice(0, 14))).toMatchObject({
      code: 'unreadable',
    });
    expect(validateNusukUpload('passport', new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toMatchObject(
      {
        code: 'unreadable',
      },
    );
  });

  it('works on a Node Buffer too', () => {
    expect(validateNusukUpload('pasfoto', Buffer.from(fakePng(480, 640))).ok).toBe(true);
  });
});
