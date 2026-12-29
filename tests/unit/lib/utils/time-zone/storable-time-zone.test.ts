import { describe, expect, it } from 'vitest';

import {
  DEFAULT_STORED_TIME_ZONE,
  isStorableTimeZone,
  storableTimeZoneOrDefault,
} from '@/lib/utils/time-zone/storable-time-zone';

describe('isStorableTimeZone', () => {
  it('accepts the Area/Location names and UTC the server accepts', () => {
    expect(isStorableTimeZone('Asia/Riyadh')).toBe(true);
    expect(isStorableTimeZone('America/Argentina/Buenos_Aires')).toBe(true);
    expect(isStorableTimeZone('UTC')).toBe(true);
    expect(isStorableTimeZone('Etc/UTC')).toBe(true);
  });

  it('refuses what the server refuses: offsets, abbreviations and Etc/GMT zones', () => {
    expect(isStorableTimeZone('Etc/GMT+3')).toBe(false);
    expect(isStorableTimeZone('Etc/GMT-3')).toBe(false);
    expect(isStorableTimeZone('GMT+3')).toBe(false);
    expect(isStorableTimeZone('CET')).toBe(false);
    expect(isStorableTimeZone('+03:00')).toBe(false);
    expect(isStorableTimeZone('posix/Europe/Amsterdam')).toBe(false);
    expect(isStorableTimeZone('Mars/Olympus_Mons')).toBe(false);
    expect(isStorableTimeZone(null)).toBe(false);
    expect(isStorableTimeZone(undefined)).toBe(false);
  });
});

describe('storableTimeZoneOrDefault', () => {
  it('keeps a storable zone', () => {
    expect(storableTimeZoneOrDefault('Asia/Jakarta')).toBe('Asia/Jakarta');
  });

  it('falls back to Europe/Amsterdam when the browser reports a zone the server would refuse', () => {
    expect(DEFAULT_STORED_TIME_ZONE).toBe('Europe/Amsterdam');
    expect(storableTimeZoneOrDefault('Etc/GMT+3')).toBe('Europe/Amsterdam');
    expect(storableTimeZoneOrDefault(null)).toBe('Europe/Amsterdam');
  });
});
