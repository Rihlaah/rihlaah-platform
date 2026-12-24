import { describe, expect, it } from 'vitest';

import { priceAmendment } from '@/lib/services/booking/amendment/amendment-pricer';

import { BAGGAGE, booking, changes, extraLine, IDS, person, tripOffer } from './amendment-fixtures';

import type {
  ExtraOffer,
  ExtrasSelectionLine,
} from '@/lib/services/booking/amendment/amendment-types';

const BAG_PRICE = 90;
const OVER_THE_MAXIMUM = 3;

const nadia = person(1, ['Nadia', 'El Idrissi'], { type: 'main' });
const yassin = person(2, ['Yassin', 'Bakkali']);

function booked(line: Partial<ExtrasSelectionLine>) {
  return booking({
    persons: [nadia, yassin],
    extrasSelection: [{ ...extraLine(BAGGAGE, 1, BAG_PRICE), ...line }],
    personExtras: [],
  });
}

function setFor(ownerId: string, quantity: number) {
  return { extras_changes: [{ booking_pilgrim_id: ownerId, extra_code: BAGGAGE, quantity }] };
}

const limitCodes = (pricing: ReturnType<typeof priceAmendment>) =>
  pricing.errors.map((error) => error.code).filter((code) => code.startsWith('EXTRA_'));

describe('amendment extras and the maximum per person (card #795)', () => {
  it('refuses 2 of an extra for one person when the booking records 1', () => {
    const pricing = priceAmendment(booked({ max_per_person: 1 }), changes(setFor(nadia.id, 2)));
    expect(limitCodes(pricing)).toContain('EXTRA_MAX_PER_PERSON');
  });

  it('leaves a booking without a recorded maximum unchanged', () => {
    const pricing = priceAmendment(booked({}), changes(setFor(nadia.id, OVER_THE_MAXIMUM)));
    expect(limitCodes(pricing)).toEqual([]);
  });

  it('refuses more than max x persons', () => {
    const pricing = priceAmendment(
      booked({ max_per_person: 1 }),
      changes({
        extras_changes: [
          ...setFor(nadia.id, 1).extras_changes,
          ...setFor(yassin.id, 2).extras_changes,
        ],
      }),
    );
    expect(limitCodes(pricing)).toContain('EXTRA_QUANTITY_EXCEEDED');
  });

  it('records the current maximum on a newly added extra', () => {
    const offer: ExtraOffer = {
      code: BAGGAGE,
      name: 'Extra bagage 23 kg',
      price_type: 'per_person',
      unit_price: BAG_PRICE,
      max_per_person: 1,
    };
    const pricing = priceAmendment(
      booking({ persons: [nadia, yassin] }),
      changes(setFor(nadia.id, 1), { currentTrip: tripOffer('T1', { extras: [offer] }) }),
    );
    expect(pricing.extrasSelection).toMatchObject([{ extra_code: BAGGAGE, max_per_person: 1 }]);
  });

  it('takes the maximum of the new trip on a trip change, also without a recorded one', () => {
    const offer: ExtraOffer = {
      code: BAGGAGE,
      name: 'Extra bagage 23 kg',
      price_type: 'per_person',
      unit_price: BAG_PRICE,
      max_per_person: 1,
    };
    const pricing = priceAmendment(
      booked({}),
      changes(
        { trip_change: { to_trip_id: IDS.trip2 } },
        { targetTrip: tripOffer('T2', { extras: [offer] }) },
      ),
    );
    expect(pricing.extrasSelection).toMatchObject([{ extra_code: BAGGAGE, max_per_person: 1 }]);
  });
});
