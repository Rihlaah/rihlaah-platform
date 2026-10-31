import { describe, expect, it } from 'vitest';

import {
  buildArchivedTripNameUpdate,
  isArchivedTripUpdateAllowed,
} from '@/lib/helpers/archived-trip-edits';

// Card #562: on an archived trip the organizer may rename it, nothing else.

describe('isArchivedTripUpdateAllowed', () => {
  it('allows a name-only update', () => {
    expect(isArchivedTripUpdateAllowed({ trip_name: 'Umrah 2025' })).toBe(true);
  });

  it('refuses a start or end date change', () => {
    expect(isArchivedTripUpdateAllowed({ start_date: '2025-01-01' })).toBe(false);
    expect(isArchivedTripUpdateAllowed({ trip_name: 'Umrah', end_date: '2025-01-10' })).toBe(false);
  });

  it('refuses any other field and an empty update', () => {
    expect(isArchivedTripUpdateAllowed({ city_count: 3 })).toBe(false);
    expect(isArchivedTripUpdateAllowed({})).toBe(false);
  });
});

describe('buildArchivedTripNameUpdate', () => {
  it('returns the new name', () => {
    expect(buildArchivedTripNameUpdate('Umrah nieuw', 'Umrah')).toEqual({
      trip_name: 'Umrah nieuw',
    });
  });

  it('returns null when the name is unchanged or blank', () => {
    expect(buildArchivedTripNameUpdate('Umrah', 'Umrah')).toBeNull();
    expect(buildArchivedTripNameUpdate('   ', 'Umrah')).toBeNull();
    expect(buildArchivedTripNameUpdate(undefined, 'Umrah')).toBeNull();
  });
});
