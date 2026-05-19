import { beforeEach, describe, expect, it } from 'vitest';

import {
  buildCohesionUnits,
  normalizeRoomType,
  parseCapacityFromType,
} from '@/lib/services/room-assignment/room-matcher';

import { makeBooking, makePilgrim, resetCounters } from './fixtures/factories';

describe('normalizeRoomType', () => {
  beforeEach(resetCounters);

  it('returns the type as-is when present', () => {
    expect(normalizeRoomType('3-persoons')).toBe('3-persoons');
  });

  it('defaults null to 2-persoons', () => {
    expect(normalizeRoomType(null)).toBe('2-persoons');
  });

  it('defaults empty string to 2-persoons', () => {
    expect(normalizeRoomType('')).toBe('2-persoons');
  });

  it('defaults undefined to 2-persoons', () => {
    expect(normalizeRoomType(undefined)).toBe('2-persoons');
  });

  it('defaults whitespace-only to 2-persoons', () => {
    expect(normalizeRoomType('   ')).toBe('2-persoons');
  });
});

describe('parseCapacityFromType', () => {
  it('extracts the leading digit', () => {
    expect(parseCapacityFromType('4-persoons')).toBe(4);
  });

  it('returns 0 when no digit is present', () => {
    expect(parseCapacityFromType('suite')).toBe(0);
  });
});

describe('buildCohesionUnits', () => {
  beforeEach(resetCounters);

  it('returns no units for an empty input', () => {
    expect(buildCohesionUnits([])).toEqual([]);
  });

  it('creates a single TRUE unit for a co-bookers-together booking with mixed genders', () => {
    const booking = makeBooking('B1', [
      { gender: 'male', co_bookers_together: true },
      { gender: 'female', co_bookers_together: true },
    ]);
    const units = buildCohesionUnits(booking);
    expect(units).toHaveLength(1);
    expect(units[0].co_bookers_together).toBe(true);
    expect(units[0].gender).toBe('mixed');
  });

  it('keeps gender single when together-booking happens to share gender', () => {
    const booking = makeBooking('B1', [
      { gender: 'male', co_bookers_together: true },
      { gender: 'male', co_bookers_together: true },
    ]);
    const units = buildCohesionUnits(booking);
    expect(units[0].gender).toBe('male');
  });

  it('splits a FALSE booking into one unit per gender', () => {
    const booking = makeBooking('B1', [
      { gender: 'male', co_bookers_together: false },
      { gender: 'female', co_bookers_together: false },
    ]);
    const units = buildCohesionUnits(booking);
    expect(units).toHaveLength(2);
    expect(units.map((unit) => unit.gender).sort()).toEqual(['female', 'male']);
    for (const unit of units) {
      expect(unit.co_bookers_together).toBe(false);
    }
  });

  it('handles a booking with mixed co_bookers_together flags (Uluwatu shape)', () => {
    const booking = makeBooking('B1', [
      { gender: 'male', co_bookers_together: false },
      { gender: 'male', co_bookers_together: false },
      { gender: 'female', co_bookers_together: true },
      { gender: 'female', co_bookers_together: true },
    ]);
    const units = buildCohesionUnits(booking);
    expect(units).toHaveLength(2);
    const togetherUnit = units.find((u) => u.co_bookers_together === true);
    const apartUnit = units.find((u) => u.co_bookers_together === false);
    expect(togetherUnit?.pilgrims).toHaveLength(2);
    expect(apartUnit?.pilgrims).toHaveLength(2);
    expect(apartUnit?.gender).toBe('male');
  });

  it('falls back to unknown_<id> when booking_number is empty', () => {
    const p = makePilgrim({ booking_number: '' });
    const units = buildCohesionUnits([p]);
    expect(units[0].booking_number).toBe(`unknown_${p.id}`);
  });

  it('orders units by descending pilgrim count', () => {
    const big = makeBooking(
      'B1',
      [
        { gender: 'male', co_bookers_together: true },
        { gender: 'male', co_bookers_together: true },
        { gender: 'male', co_bookers_together: true },
      ],
      { room_type_booked: '3-persoons' },
    );
    const small = makeBooking('B2', [{ gender: 'female', co_bookers_together: true }]);
    const units = buildCohesionUnits([...small, ...big]);
    expect(units[0].pilgrims.length).toBeGreaterThanOrEqual(units[1].pilgrims.length);
  });

  it('orders single-gender unit deterministically by last_name then id', () => {
    const booking = makeBooking('B1', [
      { gender: 'male', co_bookers_together: true, last_name: 'Zeta', id: 'z' },
      { gender: 'male', co_bookers_together: true, last_name: 'Alpha', id: 'a' },
    ]);
    const units = buildCohesionUnits(booking);
    const ordered = units[0].pilgrims.map((pilgrim) => pilgrim.id);
    expect(ordered).toEqual(['a', 'z']);
  });

  it('interleaves genders for a TRUE-flag mixed unit (so chunks become mixed)', () => {
    const booking = makeBooking('B1', [
      { gender: 'male', co_bookers_together: true, last_name: 'M1', id: 'm1' },
      { gender: 'male', co_bookers_together: true, last_name: 'M2', id: 'm2' },
      { gender: 'female', co_bookers_together: true, last_name: 'F1', id: 'f1' },
      { gender: 'female', co_bookers_together: true, last_name: 'F2', id: 'f2' },
    ]);
    const units = buildCohesionUnits(booking);
    const genders = units[0].pilgrims.map((pilgrim) => pilgrim.gender);
    expect(genders).toEqual(['male', 'female', 'male', 'female']);
  });

  it('places TRUE-flag units before FALSE-flag units of equal size', () => {
    const falsyFirst = makeBooking('A-FALSE', [{ gender: 'male', co_bookers_together: false }]);
    const truthy = makeBooking('Z-TRUE', [{ gender: 'male', co_bookers_together: true }]);
    const units = buildCohesionUnits([...falsyFirst, ...truthy]);
    expect(units[0].co_bookers_together).toBe(true);
    expect(units[1].co_bookers_together).toBe(false);
  });

  it('breaks size+flag ties by booked_type then booking_number', () => {
    const a = makeBooking('B-Z', [{ co_bookers_together: true, room_type_booked: '3-persoons' }]);
    const b = makeBooking('B-A', [{ co_bookers_together: true, room_type_booked: '2-persoons' }]);
    const units = buildCohesionUnits([...a, ...b]);
    expect(units[0].booked_type).toBe('2-persoons');
  });

  it('breaks ties on booking_number when all other keys are equal', () => {
    const z = makeBooking('Z', [{ co_bookers_together: true }]);
    const a = makeBooking('A', [{ co_bookers_together: true }]);
    const units = buildCohesionUnits([...z, ...a]);
    expect(units[0].booking_number).toBe('A');
  });

  it('makes a same-booking-only unit when one gender is missing', () => {
    const booking = makeBooking('B1', [
      { gender: 'male', co_bookers_together: false },
      { gender: 'male', co_bookers_together: false },
    ]);
    const units = buildCohesionUnits(booking);
    expect(units).toHaveLength(1);
    expect(units[0].gender).toBe('male');
  });
});
