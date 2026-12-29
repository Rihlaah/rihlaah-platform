import { describe, expect, it } from 'vitest';

import { resolveRoomTypeImageUrl } from '@/lib/services/booking/room-type-image-resolver';

const TRIP = 'https://img.test/trip.jpg';
const ORG = 'https://img.test/org.jpg';
const DEFAULT = 'https://img.test/default.jpg';

describe('resolveRoomTypeImageUrl', () => {
  it('prefers the trip photo over the organisation and default photos', () => {
    expect(
      resolveRoomTypeImageUrl('Double', [
        [{ name: 'Double', image_url: TRIP }],
        [{ name: 'Double', image_url: ORG }],
        [{ name: 'Double', image_url: DEFAULT }],
      ]),
    ).toBe(TRIP);
  });

  it('falls through an empty trip entry to the organisation, then the default', () => {
    const emptyTrip = [{ name: 'Double', image_url: '' }];
    expect(
      resolveRoomTypeImageUrl('Double', [
        emptyTrip,
        [{ name: 'Double', image_url: ORG }],
        [{ name: 'Double', image_url: DEFAULT }],
      ]),
    ).toBe(ORG);
    expect(
      resolveRoomTypeImageUrl('Double', [
        emptyTrip,
        [{ name: 'Double', image_url: null }],
        [{ name: 'Double', image_url: DEFAULT }],
      ]),
    ).toBe(DEFAULT);
  });

  it('matches names trimmed and case-insensitive, on name or room_type', () => {
    expect(
      resolveRoomTypeImageUrl(' 1-Persoons ', [[{ name: '1-persoons', image_url: TRIP }]]),
    ).toBe(TRIP);
    expect(resolveRoomTypeImageUrl('Double', [[{ room_type: ' DOUBLE ', image_url: ORG }]])).toBe(
      ORG,
    );
  });

  it('skips whitespace-only urls and entries of other room types', () => {
    expect(
      resolveRoomTypeImageUrl('Double', [
        [{ name: 'Quad', image_url: TRIP }],
        [{ name: 'Double', image_url: '   ' }],
        [{ name: 'Double', image_url: DEFAULT }],
      ]),
    ).toBe(DEFAULT);
  });

  it('returns null when nothing is set or the configs are missing', () => {
    expect(resolveRoomTypeImageUrl('Double', [null, undefined, []])).toBeNull();
    expect(resolveRoomTypeImageUrl('', [[{ name: '', image_url: TRIP }]])).toBeNull();
  });
});
