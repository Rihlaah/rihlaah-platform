/* eslint-disable no-magic-numbers -- the Nusuk numbers are what is tested */
import { describe, expect, it } from 'vitest';

import {
  NUSUK_PASFOTO_RULES,
  NUSUK_PASSPORT_RULES,
  nusukFileName,
  nusukPersonFileName,
  validateNusukSourceSize,
} from '@/lib/hajj-photo/nusuk-photo-rules';

describe('nusuk photo rules', () => {
  it('holds the agreed Nusuk numbers', () => {
    expect(NUSUK_PASFOTO_RULES).toMatchObject({
      width: 480,
      height: 640,
      mimeType: 'image/png',
      maxBytes: 1_048_576,
    });
    expect(NUSUK_PASSPORT_RULES).toMatchObject({
      maxLongSide: 1200,
      mimeType: 'image/jpeg',
      maxBytes: 1_048_576,
    });
  });

  it('names the download files', () => {
    expect(nusukFileName('pasfoto')).toBe('nusuk-pasfoto.png');
    expect(nusukFileName('passport')).toBe('nusuk-paspoort.jpg');
  });

  it('keeps the plain names for the main booker and numbers the co-travellers', () => {
    expect(nusukPersonFileName('pasfoto', 0)).toBe('nusuk-pasfoto.png');
    expect(nusukPersonFileName('passport', 0)).toBe('nusuk-paspoort.jpg');
    expect(nusukPersonFileName('pasfoto', 1)).toBe('nusuk-pasfoto-medereiziger-1.png');
    expect(nusukPersonFileName('passport', 12)).toBe('nusuk-paspoort-medereiziger-12.jpg');
  });

  it('refuses a tiny source and accepts a phone photo, in either orientation', () => {
    expect(validateNusukSourceSize('pasfoto', 100, 100)).toContain('te klein');
    expect(validateNusukSourceSize('passport', 300, 300)).toContain('te klein');
    expect(validateNusukSourceSize('pasfoto', 3000, 4000)).toBeNull();
    expect(validateNusukSourceSize('pasfoto', 4000, 3000)).toBeNull();
    expect(validateNusukSourceSize('pasfoto', 470, 4000)).not.toBeNull();
    expect(validateNusukSourceSize('passport', 4000, 3000)).toBeNull();
  });
});
