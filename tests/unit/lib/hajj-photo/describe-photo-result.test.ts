import { describe, expect, it } from 'vitest';

import {
  describePhotoResult,
  formatPhotoSize,
  type PhotoTextLanguage,
} from '@/lib/hajj-photo/describe-photo-result';
import { dutchText } from '@/lib/i18n/dutch-text';
import { translatorFor } from '@/lib/i18n/server/translator';

// Card #703: the "Controle" line of the photo tool. Dutch stays what it was ("480 × 640 px · 312 kB
// · PNG", "1,25 MB"); English and Arabic use their own units and decimal sign, and the sizes keep
// their order inside Arabic text.

const BYTES_PER_KB = 1024;
const KILOBYTES_OF_PHOTO = 312;
const MEGABYTE_AND_A_QUARTER = 1_310_720; // 1.25 MiB
const TINY_FILE_BYTES = 10;
const ISOLATE_START = '⁨';
const ISOLATE_END = '⁩';

const DUTCH: PhotoTextLanguage = { locale: 'nl', translate: dutchText('hajj.public') };

async function languageOf(locale: 'en' | 'ar'): Promise<PhotoTextLanguage> {
  return { locale, translate: await translatorFor(locale, 'hajj.public') };
}

describe('describePhotoResult', () => {
  it('keeps the Dutch line byte for byte', () => {
    const result = { width: 480, height: 640, bytes: KILOBYTES_OF_PHOTO * BYTES_PER_KB };
    expect(describePhotoResult('pasfoto', result, DUTCH)).toBe('480 × 640 px · 312 kB · PNG');
    expect(describePhotoResult('passport', { ...result, width: 1200 }, DUTCH)).toBe(
      '1200 × 640 px · 312 kB · JPG',
    );
  });

  it('writes a size in megabytes with a decimal comma in Dutch and a point in English', async () => {
    expect(formatPhotoSize(MEGABYTE_AND_A_QUARTER, DUTCH)).toBe('1,25 MB');
    expect(formatPhotoSize(MEGABYTE_AND_A_QUARTER, await languageOf('en'))).toBe('1.25 MB');
  });

  it('never shows less than 1 kB', () => {
    expect(formatPhotoSize(TINY_FILE_BYTES, DUTCH)).toBe('1 kB');
  });

  it('writes Arabic units and keeps the pixel sizes in their order', async () => {
    const arabic = await languageOf('ar');
    const line = describePhotoResult('pasfoto', { width: 480, height: 640, bytes: 2048 }, arabic);

    expect(line).toBe(`${ISOLATE_START}480 × 640${ISOLATE_END} بكسل · 2 كيلوبايت · PNG`);
    expect(formatPhotoSize(MEGABYTE_AND_A_QUARTER, arabic)).toBe('1.25 ميغابايت');
  });
});
