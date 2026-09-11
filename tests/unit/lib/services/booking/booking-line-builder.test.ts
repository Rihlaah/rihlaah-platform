import { describe, expect, it, vi } from 'vitest';

import {
  type BookingLinePilgrim,
  type BookingLineRoomSelectionItem,
  buildBookingLines,
  resolveBookingPersonTypes,
} from '@/lib/services/booking/booking-line-builder';
import {
  DEFAULT_PERSON_TYPES,
  normalizePersonType,
  type PersonTypeConfig,
} from '@/lib/types/person-type';

// §8 example config: docs/tickets/CARD_240_PERSON_TYPE_PRICING_PLAN.md
// Volwassen none/1, Kinderen zonder bed fixed 1375/0, Kind met bed discount 125/1, Baby fixed 350/0.
const exampleConfig: PersonTypeConfig[] = [
  normalizePersonType({ name: 'Volwassen', price_rule: { kind: 'none' }, room_places: 1 }),
  normalizePersonType({
    name: 'Kinderen zonder bed',
    price_rule: { kind: 'fixed', amount: 1375 },
    room_places: 0,
  }),
  normalizePersonType({
    name: 'Kind met bed',
    price_rule: { kind: 'discount', amount: 125 },
    room_places: 1,
  }),
  normalizePersonType({
    name: 'Baby',
    price_rule: { kind: 'fixed', amount: 350 },
    room_places: 0,
  }),
];

function sumLineTotals(lines: { lineTotal: number }[]): number {
  return lines.reduce((total, line) => total + line.lineTotal, 0);
}

const EXPECTED_SECTION_8_TOTAL = 8125;

describe('buildBookingLines: legacy DEFAULT_PERSON_TYPES booking', () => {
  it("reproduces today's lines exactly, including the Baby roomless line", () => {
    const pilgrims: BookingLinePilgrim[] = [
      { person_type_label: 'Volwassenen', preferred_roomtype: '2-persoons' },
      { person_type_label: 'Volwassenen', preferred_roomtype: '2-persoons' },
      { person_type_label: 'Kinderen', preferred_roomtype: '2-persoons' },
      { person_type_label: "Baby's", preferred_roomtype: null },
    ];
    const roomSelection: BookingLineRoomSelectionItem[] = [
      { room_type_label: '2-persoons', unit_price_per_person: 1925 },
    ];

    const lines = buildBookingLines({ pilgrims, roomSelection, personTypes: DEFAULT_PERSON_TYPES });

    expect(lines).toEqual([
      {
        kind: 'room',
        label: 'Volwassene',
        roomType: '2-persoons',
        quantity: 2,
        unitPrice: 1925,
        lineTotal: 3850,
      },
      {
        kind: 'room',
        label: 'Kind',
        roomType: '2-persoons',
        quantity: 1,
        unitPrice: 1925,
        lineTotal: 1925,
      },
      {
        kind: 'roomless',
        label: 'Baby (op kamer bij ouders)',
        roomType: null,
        quantity: 1,
        unitPrice: 0,
        lineTotal: 0,
      },
    ]);
  });
});

describe('buildBookingLines: §8 example booking', () => {
  it('yields room, fixed and discount lines that reconcile with total_amount 8125', () => {
    const pilgrims: BookingLinePilgrim[] = [
      { person_type_label: 'Volwassen', preferred_roomtype: '2-persoons' },
      { person_type_label: 'Volwassen', preferred_roomtype: '2-persoons' },
      { person_type_label: 'Kind met bed', preferred_roomtype: '1-persoons' },
      { person_type_label: 'Kinderen zonder bed', preferred_roomtype: null },
      { person_type_label: 'Baby', preferred_roomtype: null },
    ];
    const roomSelection: BookingLineRoomSelectionItem[] = [
      { room_type_label: '2-persoons', unit_price_per_person: 1925 },
      { room_type_label: '1-persoons', unit_price_per_person: 2675 },
    ];

    const lines = buildBookingLines({ pilgrims, roomSelection, personTypes: exampleConfig });

    expect(lines).toEqual([
      {
        kind: 'room',
        label: 'Volwassen',
        roomType: '2-persoons',
        quantity: 2,
        unitPrice: 1925,
        lineTotal: 3850,
      },
      {
        kind: 'room',
        label: 'Kind met bed',
        roomType: '1-persoons',
        quantity: 1,
        unitPrice: 2675,
        lineTotal: 2675,
      },
      {
        kind: 'fixed',
        label: 'Kinderen zonder bed',
        roomType: null,
        quantity: 1,
        unitPrice: 1375,
        lineTotal: 1375,
      },
      {
        kind: 'fixed',
        label: 'Baby',
        roomType: null,
        quantity: 1,
        unitPrice: 350,
        lineTotal: 350,
      },
      {
        kind: 'discount',
        label: 'Korting Kind met bed',
        roomType: null,
        quantity: 1,
        unitPrice: -125,
        lineTotal: -125,
      },
    ]);
    expect(sumLineTotals(lines)).toBe(EXPECTED_SECTION_8_TOTAL);
  });
});

describe('buildBookingLines: unknown person-type label', () => {
  it('falls back to the raw label verbatim for a roomed pilgrim', () => {
    const pilgrims: BookingLinePilgrim[] = [
      { person_type_label: 'Senioren', preferred_roomtype: '1-persoons' },
    ];
    const roomSelection: BookingLineRoomSelectionItem[] = [
      { room_type_label: '1-persoons', unit_price_per_person: 2675 },
    ];

    const lines = buildBookingLines({ pilgrims, roomSelection, personTypes: DEFAULT_PERSON_TYPES });

    expect(lines).toEqual([
      {
        kind: 'room',
        label: 'Senioren',
        roomType: '1-persoons',
        quantity: 1,
        unitPrice: 2675,
        lineTotal: 2675,
      },
    ]);
  });

  it('falls back to the raw label verbatim for a roomless pilgrim', () => {
    const pilgrims: BookingLinePilgrim[] = [
      { person_type_label: 'Mystery', preferred_roomtype: null },
    ];

    const lines = buildBookingLines({
      pilgrims,
      roomSelection: [],
      personTypes: DEFAULT_PERSON_TYPES,
    });

    expect(lines).toEqual([
      {
        kind: 'roomless',
        label: 'Mystery (op kamer bij ouders)',
        roomType: null,
        quantity: 1,
        unitPrice: 0,
        lineTotal: 0,
      },
    ]);
  });
});

describe('resolveBookingPersonTypes', () => {
  it('resolves the snapshot directly and never calls the trip fetcher when present', async () => {
    const fetchPersonTypesForTrip = vi.fn();
    const snapshot = [{ name: 'Volwassen', price_rule: { kind: 'none' }, room_places: 1 }];

    const result = await resolveBookingPersonTypes(
      { organization_id: 'org-1', trip_id: 'trip-1', person_types_snapshot: snapshot },
      fetchPersonTypesForTrip,
    );

    expect(fetchPersonTypesForTrip).not.toHaveBeenCalled();
    expect(result).toEqual([expect.objectContaining({ name: 'Volwassen' })]);
  });

  it('fetches the trip config for a legacy booking (snapshot NULL)', async () => {
    const fetchPersonTypesForTrip = vi.fn().mockResolvedValue(DEFAULT_PERSON_TYPES);

    const result = await resolveBookingPersonTypes(
      { organization_id: 'org-1', trip_id: 'trip-1', person_types_snapshot: null },
      fetchPersonTypesForTrip,
    );

    expect(fetchPersonTypesForTrip).toHaveBeenCalledWith('org-1', 'trip-1');
    expect(result).toBe(DEFAULT_PERSON_TYPES);
  });
});
