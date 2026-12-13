import { describe, expect, it } from 'vitest';

import {
  INVALID_TIME_ZONE,
  isInvalidTimeZoneFailure,
  resolveActivityTimeZone,
} from '@/lib/services/trip/activity-time-zone';

const NOT_A_STRING = 42;

describe('resolveActivityTimeZone', () => {
  it('returns nothing when the client sent no zone, so the server default applies', () => {
    expect(resolveActivityTimeZone(undefined)).toBeUndefined();
    expect(resolveActivityTimeZone(null)).toBeUndefined();
    expect(resolveActivityTimeZone('')).toBeUndefined();
  });

  it('returns a zone the server accepts', () => {
    expect(resolveActivityTimeZone('Asia/Jakarta')).toBe('Asia/Jakarta');
    expect(resolveActivityTimeZone('UTC')).toBe('UTC');
  });

  it.each(['Mars/Olympus_Mons', 'Etc/GMT+3', 'GMT+3', '+03:00', 'CET', NOT_A_STRING, {}])(
    'refuses %j with INVALID_TIME_ZONE',
    (value) => {
      expect(() => resolveActivityTimeZone(value)).toThrow(INVALID_TIME_ZONE);
    },
  );
});

describe('isInvalidTimeZoneFailure', () => {
  it('recognises the database refusal by its message', () => {
    expect(isInvalidTimeZoneFailure({ message: 'INVALID_TIME_ZONE', code: 'P0001' })).toBe(true);
    expect(isInvalidTimeZoneFailure({ message: 'Failed: INVALID_TIME_ZONE' })).toBe(true);
  });

  it('ignores every other error', () => {
    expect(isInvalidTimeZoneFailure({ message: 'duplicate key value' })).toBe(false);
    expect(isInvalidTimeZoneFailure(null)).toBe(false);
    expect(isInvalidTimeZoneFailure(undefined)).toBe(false);
  });
});
