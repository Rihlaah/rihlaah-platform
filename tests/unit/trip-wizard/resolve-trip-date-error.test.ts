import { describe, expect, it } from 'vitest';

import { resolveTripDateError } from '@/app/dashboard/organisator/reizen/nieuw/trip-date-error';

// Card #562: the wizard refuses a trip that would be archived on creation.
// 2026-10-27 23:30 UTC is already 2026-10-28 in Amsterdam.
const LATE_EVENING_UTC = new Date('2026-10-27T23:30:00Z');

describe('resolveTripDateError', () => {
  it('explains a past end date in Dutch', () => {
    expect(resolveTripDateError('2026-10-27', LATE_EVENING_UTC)).toBe(
      'De einddatum ligt in het verleden. Kies een einddatum vanaf vandaag.',
    );
  });

  it('accepts today and later', () => {
    expect(resolveTripDateError('2026-10-28', LATE_EVENING_UTC)).toBeNull();
  });

  it('leaves an empty end date to the step completeness check', () => {
    expect(resolveTripDateError('', LATE_EVENING_UTC)).toBeNull();
  });
});
