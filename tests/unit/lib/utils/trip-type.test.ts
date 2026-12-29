import { describe, expect, it } from 'vitest';

import {
  isHajjTrip,
  NEW_HAJJ_TRIP_PATH,
  requestedTripType,
  TRIP_TYPES,
} from '@/lib/utils/trip-type';

// Card #766: a trip is an Umrah or a Hajj trip (`trips.type`).

describe('trip type', () => {
  it('knows the two types of the database', () => {
    expect(TRIP_TYPES).toEqual(['umrah', 'hajj']);
  });

  it.each([
    [{ type: 'hajj' }, true],
    [{ type: 'umrah' }, false],
    [{ type: null }, false],
    [{}, false],
    [null, false],
    [undefined, false],
  ])('tells whether %o is a Hajj trip', (trip, expected) => {
    expect(isHajjTrip(trip)).toBe(expected);
  });

  it.each([
    ['hajj', 'hajj'],
    ['umrah', 'umrah'],
    ['HAJJ', 'umrah'],
    ['', 'umrah'],
    [null, 'umrah'],
  ])('reads the requested type %s as %s', (requested, expected) => {
    expect(requestedTripType(requested)).toBe(expected);
  });

  it('links to the wizard with Hadj preselected', () => {
    expect(NEW_HAJJ_TRIP_PATH).toBe('/dashboard/organisator/reizen/nieuw?type=hajj');
  });
});
