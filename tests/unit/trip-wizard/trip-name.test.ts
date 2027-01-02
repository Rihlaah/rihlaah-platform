import { describe, expect, it } from 'vitest';

import messages from '@/lib/i18n/messages/nl/trips.json';

import { flight, wizard } from './wizard-fixtures';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

import {
  proposedTripName,
  tripNameOf,
} from '@/app/dashboard/organisator/reizen/nieuw/domain/trip-name';

const translate = (key: string, values: Record<string, unknown> = {}): string => {
  const text = messages.create.tripName[key as 'period'];
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name]));
};
const proposal = (start: string, end: string, airline = 'Saudia', locale: EnabledLocale = 'nl') =>
  proposedTripName(
    { start_date: start, end_date: end, heenvlucht: [flight({ airline })] },
    translate as never,
    locale,
  );

describe('proposedTripName', () => {
  it('is the period with the airline, as on the design', () => {
    expect(proposal('2027-01-16', '2027-01-24')).toBe('16 t/m 24 januari (Saudia)');
  });

  it('names both months when the trip passes the end of one', () => {
    expect(proposal('2027-01-28', '2027-02-05')).toBe('28 januari t/m 5 februari (Saudia)');
  });

  it('leaves an unknown airline out', () => {
    expect(proposal('2027-01-16', '2027-01-24', '')).toBe('16 t/m 24 januari');
  });

  it('is empty until both journeys have a date', () => {
    expect(proposal('2027-01-16', '')).toBe('');
  });
});

describe('tripNameOf', () => {
  it('follows the proposal until the organizer typed a name', () => {
    const data = wizard({ trip_name: 'Umrah voorjaar' });

    expect(tripNameOf(data, '16 t/m 24 januari')).toBe('16 t/m 24 januari');
    expect(tripNameOf({ ...data, trip_name_edited: true }, '16 t/m 24 januari')).toBe(
      'Umrah voorjaar',
    );
  });
});
