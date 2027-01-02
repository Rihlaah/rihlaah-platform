import { beforeEach, describe, expect, it } from 'vitest';

import {
  buildCohesionUnits,
  findBestFitRoom,
  isRoomCompatibleForUnit,
} from '@/lib/services/room-assignment/room-matcher';

import { makeBooking, makePilgrim, makeRoom, resetCounters } from './fixtures/factories';

function singletonUnit(overrides = {}) {
  const p = makePilgrim({ co_bookers_together: false, ...overrides });
  return buildCohesionUnits([p])[0];
}

describe('isRoomCompatibleForUnit', () => {
  beforeEach(resetCounters);

  it('rejects when room_type differs', () => {
    const unit = singletonUnit({ room_type_booked: '2-persoons' });
    const room = makeRoom({ capacity: 1, room_type: '1-persoons' });
    expect(isRoomCompatibleForUnit(room, unit)).toBe(false);
  });

  it('rejects when capacity is insufficient', () => {
    const booking = makeBooking('B1', [
      { co_bookers_together: true },
      { co_bookers_together: true },
    ]);
    const unit = buildCohesionUnits(booking)[0];
    const room = makeRoom({ capacity: 1, room_type: '2-persoons' });
    expect(isRoomCompatibleForUnit(room, unit)).toBe(false);
  });

  it('accepts an empty room of the right type', () => {
    const unit = singletonUnit();
    const room = makeRoom({ capacity: 2, room_type: '2-persoons' });
    expect(isRoomCompatibleForUnit(room, unit)).toBe(true);
  });

  it('rejects a room with a clashing gender_type', () => {
    const unit = singletonUnit({ gender: 'female' });
    const occupant = makePilgrim({ gender: 'male', co_bookers_together: false });
    const room = makeRoom({
      capacity: 2,
      room_type: '2-persoons',
      gender_type: 'Male',
      occupants: [occupant],
    });
    expect(isRoomCompatibleForUnit(room, unit)).toBe(false);
  });

  it('accepts a male unit into a Male-locked room with capacity', () => {
    const occupant = makePilgrim({ gender: 'male', co_bookers_together: false });
    const unit = singletonUnit({ gender: 'male' });
    const room = makeRoom({
      capacity: 2,
      room_type: '2-persoons',
      gender_type: 'Male',
      occupants: [occupant],
    });
    expect(isRoomCompatibleForUnit(room, unit)).toBe(true);
  });

  it('rejects a unit when a TRUE-flag occupant from another booking is present', () => {
    const occupant = makePilgrim({ booking_number: 'B1', co_bookers_together: true });
    const room = makeRoom({
      capacity: 2,
      room_type: '2-persoons',
      occupants: [occupant],
      gender_type: 'Male',
    });
    const unit = singletonUnit({ booking_number: 'B2', co_bookers_together: false });
    expect(isRoomCompatibleForUnit(room, unit)).toBe(false);
  });

  it('rejects a TRUE-flag unit into a room with any cross-booking occupant', () => {
    const occupant = makePilgrim({ booking_number: 'B1', co_bookers_together: false });
    const room = makeRoom({
      capacity: 2,
      room_type: '2-persoons',
      occupants: [occupant],
      gender_type: 'Male',
    });
    const unit = singletonUnit({ booking_number: 'B2', co_bookers_together: true });
    expect(isRoomCompatibleForUnit(room, unit)).toBe(false);
  });

  it('accepts a mixed unit into an empty room', () => {
    const booking = makeBooking('B1', [
      { gender: 'male', co_bookers_together: true },
      { gender: 'female', co_bookers_together: true },
    ]);
    const unit = buildCohesionUnits(booking)[0];
    const room = makeRoom({ capacity: 2, room_type: '2-persoons' });
    expect(isRoomCompatibleForUnit(room, unit)).toBe(true);
  });

  it('rejects a mixed unit into an already-Mixed room from a different booking', () => {
    const a = makePilgrim({ booking_number: 'B1', gender: 'male', co_bookers_together: true });
    const b = makePilgrim({ booking_number: 'B1', gender: 'female', co_bookers_together: true });
    const room = makeRoom({
      capacity: 4,
      room_type: '4-persoons',
      occupants: [a, b],
      gender_type: 'Mixed',
    });
    const booking2 = makeBooking('B2', [
      { gender: 'male', co_bookers_together: true, room_type_booked: '4-persoons' },
      { gender: 'female', co_bookers_together: true, room_type_booked: '4-persoons' },
    ]);
    const unit = buildCohesionUnits(booking2)[0];
    expect(isRoomCompatibleForUnit(room, unit)).toBe(false);
  });
});

describe('findBestFitRoom', () => {
  beforeEach(resetCounters);

  it('returns null when no candidate rooms exist', () => {
    const unit = singletonUnit({ room_type_booked: '3-persoons' });
    const rooms = [makeRoom({ capacity: 2, room_type: '2-persoons' })];
    expect(findBestFitRoom(unit, rooms)).toBeNull();
  });

  it('chooses the room with the smallest remaining capacity', () => {
    const unit = singletonUnit();
    const empty = makeRoom({ capacity: 2, room_type: '2-persoons', room_number: '999' });
    const occupant = makePilgrim({ gender: 'male', co_bookers_together: false });
    const partial = makeRoom({
      capacity: 2,
      room_type: '2-persoons',
      gender_type: 'Male',
      occupants: [occupant],
      room_number: '001',
    });
    const chosen = findBestFitRoom(unit, [empty, partial]);
    expect(chosen?.id).toBe(partial.id);
  });

  it('breaks ties on room_number ascending', () => {
    const unit = singletonUnit();
    const a = makeRoom({ capacity: 2, room_type: '2-persoons', room_number: '002' });
    const b = makeRoom({ capacity: 2, room_type: '2-persoons', room_number: '001' });
    const chosen = findBestFitRoom(unit, [a, b]);
    expect(chosen?.room_number).toBe('001');
  });

  it('prefers a room of the hotel over an equally good spare room, whatever the number', () => {
    const unit = singletonUnit();
    const own = makeRoom({ capacity: 2, room_type: '2-persoons', room_number: '002' });
    const spare = makeRoom({ capacity: 2, room_type: '2-persoons', room_number: '001' });
    spare.is_spare = true;
    expect(findBestFitRoom(unit, [spare, own])?.id).toBe(own.id);
    expect(findBestFitRoom(unit, [own, spare])?.id).toBe(own.id);
  });
});
