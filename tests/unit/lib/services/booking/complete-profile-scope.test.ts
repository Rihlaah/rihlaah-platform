import { describe, expect, it } from 'vitest';

import {
  reduceRoomSelection,
  scopeBookingToToken,
} from '@/lib/services/booking/complete-profile-scope';

const PILGRIMS = [
  { id: 'main', type: 'main', preferred_roomtype: 'Dubbel' },
  { id: 'old', type: 'dependent', preferred_roomtype: 'Dubbel' },
  { id: 'new', type: 'dependent', preferred_roomtype: null },
];

const BOOKING = {
  booking_pilgrims: PILGRIMS,
  room_selection: [
    { room_type_label: 'Dubbel', quantity: 2 },
    { room_type_label: 'Single', quantity: 1 },
  ],
};

describe('scopeBookingToToken', () => {
  const scoped = scopeBookingToToken(BOOKING, { isPartial: true, bookingPilgrimIds: ['new'] }, []);

  it('shows only the persons of the token', () => {
    expect(scoped.booking_pilgrims?.map((pilgrim) => pilgrim.id)).toEqual(['new']);
  });

  it('keeps the hidden main booker as context for "same as main booker"', () => {
    expect(scoped.main_booker_context?.id).toBe('main');
  });

  it('takes rooms of the hidden persons out of the choice list', () => {
    expect(scoped.room_selection).toEqual([{ room_type_label: 'Single', quantity: 1 }]);
  });

  it('has no context when the main booker is in the token', () => {
    const withMain = scopeBookingToToken(
      BOOKING,
      { isPartial: true, bookingPilgrimIds: ['main'] },
      [],
    );

    expect(withMain.main_booker_context).toBeNull();
  });
});

describe('reduceRoomSelection', () => {
  it('passes null through', () => {
    expect(reduceRoomSelection(null, ['Dubbel'])).toBeNull();
  });
});
