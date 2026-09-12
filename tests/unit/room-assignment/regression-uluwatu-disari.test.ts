import { describe, expect, it } from 'vitest';

import { allocate } from '@/lib/services/room-assignment/room-matcher';

import { LEGACY_ROOM_TYPE_PLACES } from './fixtures/factories';
import {
  expectAllInvariants,
  expectNoneUnassigned,
  expectPilgrimAssigned,
  expectPilgrimsInSameRoom,
  pilgrimRoom,
  rerunSameInputDeterministic,
} from './fixtures/invariants';
import { buildScenarioRooms, PILGRIM_IDS, SCENARIO_PILGRIMS } from './fixtures/scenario-rooms-md';

describe('Regression — Uluwatu / Disari / Eenmans scenario', () => {
  it('keeps Hamid + Harun Uluwatu in the same room', () => {
    const rooms = buildScenarioRooms();
    const allocation = allocate({
      pilgrims: SCENARIO_PILGRIMS,
      rooms,
      roomTypePlaces: LEGACY_ROOM_TYPE_PLACES,
    });
    const ctx = { pilgrims: SCENARIO_PILGRIMS, rooms, allocation };
    expectPilgrimsInSameRoom(ctx, [PILGRIM_IDS.Hamid, PILGRIM_IDS.Harun]);
  });

  it('keeps Yassir + Yaacoub Disari in the same room', () => {
    const rooms = buildScenarioRooms();
    const allocation = allocate({
      pilgrims: SCENARIO_PILGRIMS,
      rooms,
      roomTypePlaces: LEGACY_ROOM_TYPE_PLACES,
    });
    const ctx = { pilgrims: SCENARIO_PILGRIMS, rooms, allocation };
    expectPilgrimsInSameRoom(ctx, [PILGRIM_IDS.Yassir, PILGRIM_IDS.Yaacoub]);
  });

  it('keeps Hayat + Hajar Uluwatu in the same room', () => {
    const rooms = buildScenarioRooms();
    const allocation = allocate({
      pilgrims: SCENARIO_PILGRIMS,
      rooms,
      roomTypePlaces: LEGACY_ROOM_TYPE_PLACES,
    });
    const ctx = { pilgrims: SCENARIO_PILGRIMS, rooms, allocation };
    expectPilgrimsInSameRoom(ctx, [PILGRIM_IDS.Hayat, PILGRIM_IDS.Hajar]);
  });

  it('keeps Yamini + Yara Disari in the same room', () => {
    const rooms = buildScenarioRooms();
    const allocation = allocate({
      pilgrims: SCENARIO_PILGRIMS,
      rooms,
      roomTypePlaces: LEGACY_ROOM_TYPE_PLACES,
    });
    const ctx = { pilgrims: SCENARIO_PILGRIMS, rooms, allocation };
    expectPilgrimsInSameRoom(ctx, [PILGRIM_IDS.Yamini, PILGRIM_IDS.Yara]);
  });

  it('assigns Issam Eenmans to a 2-persoons room', () => {
    const rooms = buildScenarioRooms();
    const allocation = allocate({
      pilgrims: SCENARIO_PILGRIMS,
      rooms,
      roomTypePlaces: LEGACY_ROOM_TYPE_PLACES,
    });
    const ctx = { pilgrims: SCENARIO_PILGRIMS, rooms, allocation };
    expectPilgrimAssigned(ctx, PILGRIM_IDS.Issam);
    expect(pilgrimRoom(ctx, PILGRIM_IDS.Issam)?.room_type).toBe('2-persoons');
  });

  it('places all 28 pilgrims and produces no unassigned', () => {
    const rooms = buildScenarioRooms();
    const allocation = allocate({
      pilgrims: SCENARIO_PILGRIMS,
      rooms,
      roomTypePlaces: LEGACY_ROOM_TYPE_PLACES,
    });
    expect(allocation.assignments).toHaveLength(SCENARIO_PILGRIMS.length);
    expectNoneUnassigned({ pilgrims: SCENARIO_PILGRIMS, rooms, allocation });
  });

  it('satisfies every business invariant', () => {
    const rooms = buildScenarioRooms();
    const allocation = allocate({
      pilgrims: SCENARIO_PILGRIMS,
      rooms,
      roomTypePlaces: LEGACY_ROOM_TYPE_PLACES,
    });
    expectAllInvariants({ pilgrims: SCENARIO_PILGRIMS, rooms, allocation });
  });

  it('is deterministic across reruns with identical input', () => {
    const rooms1 = buildScenarioRooms();
    const first = allocate({
      pilgrims: SCENARIO_PILGRIMS,
      rooms: rooms1,
      roomTypePlaces: LEGACY_ROOM_TYPE_PLACES,
    });
    const rooms2 = buildScenarioRooms();
    const second = allocate({
      pilgrims: SCENARIO_PILGRIMS,
      rooms: rooms2,
      roomTypePlaces: LEGACY_ROOM_TYPE_PLACES,
    });
    rerunSameInputDeterministic(first.assignments, second.assignments);
  });
});
