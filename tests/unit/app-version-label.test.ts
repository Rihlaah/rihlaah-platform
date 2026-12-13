import { describe, expect, it } from 'vitest';

import { APP_NOT_OPENED_LABEL, formatAppVersion } from '@/lib/utils/app-version-label';

describe('formatAppVersion', () => {
  it('returns the reported version', () => {
    expect(formatAppVersion('2.0.0')).toBe('2.0.0');
  });

  it.each([null, undefined, '', '   '])('falls back to the not-opened label for %j', (value) => {
    expect(formatAppVersion(value)).toBe(APP_NOT_OPENED_LABEL);
  });

  it('uses the exact Dutch copy', () => {
    expect(APP_NOT_OPENED_LABEL).toBe('Nog niet geopend');
  });
});
