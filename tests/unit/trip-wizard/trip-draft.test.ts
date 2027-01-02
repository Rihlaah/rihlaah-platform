// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { flight, stay, wizard } from './wizard-fixtures';

import {
  loadTripDraft,
  removeTripDraft,
  restoredTripData,
  saveTripDraft,
} from '@/app/dashboard/organisator/reizen/nieuw/domain/trip-draft';

// Card #853: the draft stays in the browser, for this user in this organization.

const OWNER = { userId: 'user-1', organizationId: 'org-1' };

beforeEach(() => window.localStorage.clear());

describe('trip draft', () => {
  it('comes back with its step and the progress of the creation', () => {
    const data = wizard({ flight_numbers: { heen: 'SV100', terug: 'SV100' } });
    const progress = { tripId: 'trip-1', saved: { 'stay-0': 'stay-1' } };
    saveTripDraft(OWNER, { data, step: 'rooms', progress });
    expect(loadTripDraft(OWNER)).toMatchObject({
      step: 'rooms',
      progress,
      data: { trip_name: 'Umrah' },
    });
  });

  it.each([
    ['another user', { ...OWNER, userId: 'user-2' }],
    ['another organization', { ...OWNER, organizationId: 'org-2' }],
  ])('is not shown to %s', (_case, owner) => {
    saveTripDraft(OWNER, { data: wizard({}), step: 'flights' });
    expect(loadTripDraft(owner)).toBeNull();
  });

  it('is gone once removed', () => {
    saveTripDraft(OWNER, { data: wizard({}), step: 'flights' });
    removeTripDraft(OWNER);
    expect(loadTripDraft(OWNER)).toBeNull();
  });

  it('ignores what it cannot read and a storage that is full', () => {
    saveTripDraft(OWNER, { data: wizard({}), step: 'flights' });
    const [key] = Object.keys(window.localStorage);
    window.localStorage.setItem(key, '{broken');
    expect(loadTripDraft(OWNER)).toBeNull();

    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    expect(() => saveTripDraft(OWNER, { data: wizard({}), step: 'flights' })).not.toThrow();
    full.mockRestore();
  });
});

// The session guard can hand over a draft that the previous release saved.
describe('restoredTripData', () => {
  it('fills in what an older draft does not have', () => {
    const restored = restoredTripData({
      trip_name: 'Mijn reis',
      city_count: 1,
      cities: [stay('Medina', 4), stay('', 0)],
      heenvlucht: [flight({ flight_number: 'SV200' }), flight({ flight_number: 'SV1420' })],
      transportModes: [],
    });
    expect(restored).toMatchObject({
      trip_name_edited: true,
      flight_numbers: { heen: 'SV200, SV1420', terug: '' },
      transportModes: [],
    });
    expect(restored.cities).toHaveLength(1);
    expect(restored.room_types).toHaveLength(4);
  });

  it('keeps the numbers that were typed but not fetched yet', () => {
    const typed = wizard({ flight_numbers: { heen: 'SV200', terug: '' } });
    expect(restoredTripData(typed).flight_numbers.heen).toBe('SV200');
  });
});
