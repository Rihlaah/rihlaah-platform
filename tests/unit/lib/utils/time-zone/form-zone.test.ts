import { describe, expect, it } from 'vitest';

import { resolveDefaultFormZone } from '@/lib/utils/time-zone/form-zone';

const MEDINA = { zone: 'Asia/Riyadh', place: 'Medina' };

describe('resolveDefaultFormZone', () => {
  it('a new item defaults to the device zone, also when a stay is known', () => {
    expect(
      resolveDefaultFormZone({
        storedZone: undefined,
        isNewItem: true,
        stay: MEDINA,
        deviceZone: 'Europe/London',
      }),
    ).toBe('Europe/London');
  });

  it('an existing item keeps its stored zone', () => {
    expect(
      resolveDefaultFormZone({
        storedZone: 'Asia/Jakarta',
        isNewItem: false,
        stay: MEDINA,
        deviceZone: 'Europe/Amsterdam',
      }),
    ).toBe('Asia/Jakarta');
  });

  it('an old item without a zone gets the stay zone, else the device zone', () => {
    const base = { storedZone: null, isNewItem: false, deviceZone: 'Europe/Amsterdam' };
    expect(resolveDefaultFormZone({ ...base, stay: MEDINA })).toBe('Asia/Riyadh');
    expect(resolveDefaultFormZone({ ...base, stay: null })).toBe('Europe/Amsterdam');
  });

  it('falls back to Europe/Amsterdam when the device zone is unknown or one the server refuses', () => {
    const base = { storedZone: null, isNewItem: true, stay: null };
    expect(resolveDefaultFormZone({ ...base, deviceZone: null })).toBe('Europe/Amsterdam');
    expect(resolveDefaultFormZone({ ...base, deviceZone: 'Etc/GMT+3' })).toBe('Europe/Amsterdam');
  });
});
