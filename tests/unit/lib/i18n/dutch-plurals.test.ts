import { createTranslator } from 'next-intl';

import { describe, expect, it } from 'vitest';

import { dutchText } from '@/lib/i18n/dutch-text';
import englishTrips from '@/lib/i18n/messages/en/trips.json';
import { formatDayOffset } from '@/lib/utils/time-zone/flight-timing';

// Card #703: the Dutch plurals read exactly as they did before translation.

describe('Dutch plurals', () => {
  it('writes the day offset of a flight as "+1 dag", "+2 dagen" and "−1 dag"', () => {
    expect(formatDayOffset(1)).toBe('+1 dag');
    expect(formatDayOffset(2)).toBe('+2 dagen');
    expect(formatDayOffset(-1)).toBe('−1 dag');
  });

  it('writes the nights of a city as "1 nacht" and "2 nachten"', () => {
    const translate = dutchText('trips.create.stays');
    expect(translate('nightCount', { count: 1 })).toBe('1 nacht');
    expect(translate('nightCount', { count: 2 })).toBe('2 nachten');
  });
});

describe('the places of a partly filled room', () => {
  it('follow the count in English', () => {
    const translate = createTranslator({
      locale: 'en',
      messages: { trips: englishTrips },
      namespace: 'trips.notifications.partialRoom',
    });

    expect(translate('placesBooked', { remainder: 1, places: 3 })).toBe(
      '1 of the 3 places is booked',
    );
    expect(translate('placesBooked', { remainder: 2, places: 3 })).toBe(
      '2 of the 3 places are booked',
    );
  });
});

describe('the counted sentences of the room screens', () => {
  it('agree with the number of pilgrims taken out of a removed room', () => {
    const translate = dutchText('trips.rooms.removal');

    expect(translate('pilgrimsRemoved', { count: 1 })).toBe(
      '1 pelgrim wordt uit de kamer gehaald.',
    );
    expect(translate('pilgrimsRemoved', { count: 2 })).toBe(
      '2 pelgrims worden uit hun kamer gehaald.',
    );
  });

  it('agree with the number of room types on a hotel to copy from', () => {
    const translate = dutchText('trips.rooms.copy');

    expect(translate('roomTypesAvailable', { count: 1 })).toBe('1 kamertype beschikbaar');
    expect(translate('roomTypesAvailable', { count: 3 })).toBe('3 kamertypes beschikbaar');
  });
});

describe('the counted sentences of the upgrade screens', () => {
  it('agree with the nights of a stay on the booking timeline', () => {
    const translate = dutchText('public.booking.timeline');

    expect(translate('nights', { count: 1 })).toBe('1 nacht');
    expect(translate('nights', { count: 6 })).toBe('6 nachten');
  });

  it('agree with the extras total while changing a booking', () => {
    const translate = dutchText('bookings.amend.extrasStep');

    expect(translate('bookingTotal', { count: 1 })).toBe('Totaal boeking: 1 extra');
    expect(translate('bookingTotal', { count: 4 })).toBe("Totaal boeking: 4 extra's");
  });
});
