import { expect } from 'vitest';

import type {
  AllocationOutcome,
  AssignmentResult,
  PilgrimForAssignment,
  RoomDefinition,
} from '@/lib/services/room-assignment/types';

export interface AssignmentContext {
  pilgrims: PilgrimForAssignment[];
  rooms: RoomDefinition[];
  allocation: AllocationOutcome;
}

export function pilgrimRoom(ctx: AssignmentContext, pilgrimId: string): RoomDefinition | undefined {
  const assignment = ctx.allocation.assignments.find((entry) => entry.pilgrim_id === pilgrimId);
  if (!assignment) {
    return undefined;
  }
  return ctx.rooms.find((room) => room.id === assignment.room_availability_id);
}

export function expectPilgrimsInSameRoom(ctx: AssignmentContext, ids: string[]): void {
  const rooms = ids.map((id) => pilgrimRoom(ctx, id)?.id);
  expect(new Set(rooms).size, `Expected pilgrims ${ids.join(',')} in same room`).toBe(1);
  expect(rooms[0]).toBeDefined();
}

export function expectPilgrimAssigned(ctx: AssignmentContext, pilgrimId: string): void {
  const room = pilgrimRoom(ctx, pilgrimId);
  expect(room, `Expected pilgrim ${pilgrimId} to be assigned`).toBeDefined();
}

export function expectNoneUnassigned(ctx: AssignmentContext): void {
  expect(ctx.allocation.unassigned, 'Expected no unassigned pilgrims').toEqual([]);
}

export function expectCapacityRespected(ctx: AssignmentContext): void {
  for (const room of ctx.rooms) {
    expect(
      room.occupants.length <= room.capacity,
      `Room ${room.room_number} over capacity: ${room.occupants.length}/${room.capacity}`,
    ).toBe(true);
  }
}

export function expectRoomTypesRespected(ctx: AssignmentContext): void {
  for (const assignment of ctx.allocation.assignments) {
    const pilgrim = ctx.pilgrims.find((p) => p.id === assignment.pilgrim_id);
    const room = ctx.rooms.find((r) => r.id === assignment.room_availability_id);
    if (!pilgrim || !room) {
      continue;
    }
    const bookedType = pilgrim.room_type_booked.trim();
    if (bookedType.length === 0) {
      // No booked type means no room-type preference: any room qualifies.
      continue;
    }
    expect(
      room.room_type,
      `Pilgrim ${pilgrim.id} booked ${bookedType} but is in ${room.room_type}`,
    ).toBe(bookedType);
  }
}

export function expectBookingCohesionRules(ctx: AssignmentContext): void {
  for (const room of ctx.rooms) {
    if (room.occupants.length === 0) {
      continue;
    }
    const bookings = new Set(room.occupants.map((occupant) => occupant.booking_number));
    const hasTogetherFlag = room.occupants.some((occupant) => occupant.co_bookers_together);
    if (hasTogetherFlag) {
      expect(
        bookings.size,
        `Room ${room.room_number} mixes bookings despite a co_bookers_together occupant`,
      ).toBe(1);
    }
  }
}

export function expectGenderRules(ctx: AssignmentContext): void {
  for (const room of ctx.rooms) {
    if (room.occupants.length === 0) {
      continue;
    }
    const hasMale = room.occupants.some((occupant) => occupant.gender === 'male');
    const hasFemale = room.occupants.some((occupant) => occupant.gender === 'female');
    if (!(hasMale && hasFemale)) {
      continue;
    }
    const bookings = new Set(room.occupants.map((occupant) => occupant.booking_number));
    const allTogether = room.occupants.every((occupant) => occupant.co_bookers_together);
    expect(
      bookings.size === 1 && allTogether,
      `Room ${room.room_number} mixes genders but requires all occupants TRUE-flagged and same booking`,
    ).toBe(true);
  }
}

export function expectCrossBookingRoomsAreFalseFlagOnly(ctx: AssignmentContext): void {
  for (const room of ctx.rooms) {
    const bookings = new Set(room.occupants.map((occupant) => occupant.booking_number));
    if (bookings.size <= 1) {
      continue;
    }
    for (const occupant of room.occupants) {
      expect(
        occupant.co_bookers_together,
        `Room ${room.room_number} mixes bookings but ${occupant.id} is co_bookers_together=true`,
      ).toBe(false);
    }
  }
}

export function expectGenderTypePersistedCorrectly(ctx: AssignmentContext): void {
  for (const room of ctx.rooms) {
    if (room.occupants.length === 0) {
      expect(room.gender_type).toBeNull();
      continue;
    }
    const hasMale = room.occupants.some((occupant) => occupant.gender === 'male');
    const hasFemale = room.occupants.some((occupant) => occupant.gender === 'female');
    let expected: 'Male' | 'Female' | 'Mixed' = 'Male';
    if (hasMale && hasFemale) {
      expected = 'Mixed';
    } else if (hasFemale) {
      expected = 'Female';
    }
    expect(room.gender_type, `Room ${room.room_number} gender_type mismatch`).toBe(expected);
  }
}

export function expectAllInvariants(ctx: AssignmentContext): void {
  expectCapacityRespected(ctx);
  expectRoomTypesRespected(ctx);
  expectBookingCohesionRules(ctx);
  expectGenderRules(ctx);
  expectCrossBookingRoomsAreFalseFlagOnly(ctx);
  expectGenderTypePersistedCorrectly(ctx);
}

export function assignmentMap(allocation: AllocationOutcome): Map<string, string> {
  return new Map(
    allocation.assignments.map((entry) => [entry.pilgrim_id, entry.room_availability_id]),
  );
}

export function rerunSameInputDeterministic(
  first: AssignmentResult[],
  second: AssignmentResult[],
): void {
  const sortedFirst = [...first].sort((a, b) => a.pilgrim_id.localeCompare(b.pilgrim_id));
  const sortedSecond = [...second].sort((a, b) => a.pilgrim_id.localeCompare(b.pilgrim_id));
  expect(sortedSecond).toEqual(sortedFirst);
}
