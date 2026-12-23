import { describe, expect, it, vi } from 'vitest';

import { bookingSettingsErrorMessage } from '@/lib/booking-settings/booking-categories';
import { isApiErrorCode } from '@/lib/helpers/api-error';
import { upgradeHotelErrorKey } from '@/lib/repositories/upgrade-hotel-repository';

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));

describe('refusals of the upgrade hotel', () => {
  it('passes on a booking refused because the extra has no hotel', () => {
    expect(isApiErrorCode('EXTRA_UPGRADE_HOTEL_REQUIRED')).toBe(true);
  });

  it.each([
    ['EXTRA_UPGRADE_HOTEL_REQUIRED', 'Kies bij elke hotelupgrade een upgradehotel.'],
    [
      'EXTRA_UPGRADE_HOTEL_INVALID',
      'Het gekozen upgradehotel hoort niet bij deze reis. Kies het opnieuw.',
    ],
    ['EXTRA_PRICE_TYPE_INVALID', 'Een hotelupgrade wordt altijd per persoon berekend.'],
    ['EXTRA_MAX_PER_PERSON_INVALID', 'Het maximum per persoon van een extra is ongeldig.'],
  ])('explains %s when the settings are saved', (code, message) => {
    expect(bookingSettingsErrorMessage(code)).toBe(message);
  });

  it.each([
    ['Database error: UPGRADE_HOTEL_OTHER_TRIP', 'otherTrip'],
    ['Database error: UPGRADE_HOTEL_NESTED', 'nested'],
    ['Database error: UPGRADE_HOTEL_HAS_ROOM_ASSIGNMENTS', 'hasRoomAssignments'],
    ['Database error: something else', null],
  ])('recognises the refusal in %s', (message, key) => {
    expect(upgradeHotelErrorKey(message)).toBe(key);
  });
});
