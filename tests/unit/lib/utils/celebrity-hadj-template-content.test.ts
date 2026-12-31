import { describe, expect, it } from 'vitest';

import {
  airlineLogoOf,
  checkLinesOf,
  CHH_TEXT_LABELS,
  formatIsoTripDate,
  textByLabel,
} from '@/lib/utils/celebrity-hadj-template-content';

// Card #757: the Celebrity template picks the trip's texts by label; a trip without the labels
// renders what it always did.

const TEXTS = [
  { label: 'Hotel Mekka', value: 'Address Jabal Omar' },
  { label: 'periode', value: 'December' },
  { label: 'Beoordeling', value: '700+ klanten' },
];

describe('textByLabel', () => {
  it('finds a text whatever the case and spacing of the label', () => {
    expect(textByLabel(TEXTS, 'Periode')).toBe('December');
    expect(textByLabel(TEXTS, ' hotel   mekka ')).toBe('Address Jabal Omar');
  });

  it('gives null when the label is missing or the list is empty', () => {
    expect(textByLabel(TEXTS, 'Hotelklasse')).toBeNull();
    expect(textByLabel([], 'Periode')).toBeNull();
    expect(textByLabel(undefined, 'Periode')).toBeNull();
  });
});

describe('checkLinesOf', () => {
  const legacy = { text_field_1: 'one', text_field_2: '', text_field_3: 'three' };

  it('uses the labelled lines, in the fixed order, when at least one exists', () => {
    expect(checkLinesOf(TEXTS, legacy)).toEqual(['December', 'Address Jabal Omar']);
  });

  it('falls back to the five legacy fields when no check line label exists', () => {
    expect(checkLinesOf([{ label: 'Beoordeling', value: 'x' }], legacy)).toEqual(['one', 'three']);
    expect(checkLinesOf([], legacy)).toEqual(['one', 'three']);
  });

  it('knows the labels of the contract', () => {
    expect(CHH_TEXT_LABELS.checkLines).toEqual([
      'Periode',
      'Hotelklasse',
      'Vliegmaatschappij',
      'Hotel Madinah',
      'Hotel Mekka',
    ]);
  });
});

describe('airlineLogoOf', () => {
  it('shows the Saudia logo for SV', () => {
    expect(airlineLogoOf({ airline_ref: { iata_code: 'SV' }, airline: 'Saudia' })).toEqual({
      kind: 'logo',
      src: '/checkout-templates/celebrity-holidays-hadj/logo-saudia.svg',
      alt: 'Saudi Arabian Airlines',
    });
  });

  it('shows the Royal Jordanian logo for RJ', () => {
    expect(airlineLogoOf({ airline_ref: { iata_code: 'rj' } })).toEqual({
      kind: 'logo',
      src: '/checkout-templates/celebrity-holidays-hadj/logo-royal-jordanian.jpg',
      alt: 'Royal Jordanian',
    });
  });

  it('shows the Saudia logo for an unknown code when the name says saudi', () => {
    const result = airlineLogoOf({ airline_ref: { iata_code: 'XX' }, airline: 'Saudi Airlines' });
    expect(result).toMatchObject({ kind: 'logo', alt: 'Saudi Arabian Airlines' });
  });

  it('shows the airline name when no logo is known', () => {
    expect(
      airlineLogoOf({ airline_ref: { iata_code: 'TK' }, airline: 'Turkish Airlines' }),
    ).toEqual({
      kind: 'name',
      name: 'Turkish Airlines',
    });
  });

  it('keeps the Saudia logo as today when the flight has no airline at all', () => {
    expect(airlineLogoOf({})).toMatchObject({ kind: 'logo', alt: 'Saudi Arabian Airlines' });
    expect(airlineLogoOf(undefined)).toMatchObject({ kind: 'logo' });
  });
});

// The logo uploaded for the airline in admin goes before the built-in files.
describe('airlineLogoOf with an uploaded logo', () => {
  const url = 'https://cdn.test/airlines/sv.png';

  it('shows the uploaded logo, also for an airline with a built-in one', () => {
    expect(
      airlineLogoOf({ airline_ref: { iata_code: 'SV', image_url: url }, airline: 'Saudia' }),
    ).toEqual({ kind: 'uploaded', src: url, alt: 'Saudia' });
  });

  it('uses the IATA code as alt text without an airline name', () => {
    expect(airlineLogoOf({ airline_ref: { iata_code: 'tk', image_url: url } })).toEqual({
      kind: 'uploaded',
      src: url,
      alt: 'TK',
    });
  });

  it.each([null, '', 'http://cdn.test/sv.png', 'javascript:alert(1)', '/sv.png'])(
    'ignores a logo link that is not https: %s',
    (image_url) => {
      expect(airlineLogoOf({ airline_ref: { iata_code: 'SV', image_url } })).toMatchObject({
        kind: 'logo',
        alt: 'Saudi Arabian Airlines',
      });
      expect(
        airlineLogoOf({ airline_ref: { iata_code: 'TK', image_url }, airline: 'Turkish Airlines' }),
      ).toEqual({ kind: 'name', name: 'Turkish Airlines' });
    },
  );
});

// Card #757 (f06): the live Celebrity page writes trip dates as 2027-01-07.
describe('formatIsoTripDate', () => {
  it('writes a trip date year first', () => {
    expect(formatIsoTripDate('2027-01-07')).toBe('2027-01-07');
    expect(formatIsoTripDate('2027-01-07T00:00:00Z')).toBe('2027-01-07');
  });

  it('gives an empty text for a missing date and passes other text through', () => {
    expect(formatIsoTripDate(null)).toBe('');
    expect(formatIsoTripDate('soon')).toBe('soon');
  });
});
