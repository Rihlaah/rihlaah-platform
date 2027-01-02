import { describe, expect, it } from 'vitest';

import {
  bedlessPersonTypeLabels,
  buildBedlessOccupancySuffix,
  countBedOccupants,
  countBedsTaken,
  countRoomGuides,
  personTypeSingularName,
} from '@/lib/utils/room-occupancy-label';

import type { RoomAssignment, RoomGuideAssignment } from '@/lib/types';
import type { PersonTypeConfig } from '@/lib/types/person-type';

/**
 * Card #246: the kamerindeling occupancy column used to call every occupant
 * without a bed a "baby". It now names them by the person type they booked.
 */

const PERSON_TYPES: PersonTypeConfig[] = [
  {
    name: 'Volwassenen',
    active: true,
    price_rule: { kind: 'none' },
    room_places: 1,
    label_singular: 'Volwassene',
  },
  {
    name: "Baby's",
    active: true,
    price_rule: { kind: 'fixed', amount: 0 },
    room_places: 0,
    label_singular: 'Baby',
  },
  {
    name: 'Kinderen zonder bed',
    active: true,
    price_rule: { kind: 'fixed', amount: 150 },
    room_places: 0,
    label_singular: 'Kind zonder bed',
  },
];

function assignment(pilgrimId: string, roomTypeBooked: string | null): RoomAssignment {
  return {
    id: `assignment-${pilgrimId}`,
    room_availability_id: 'room-1',
    pilgrim_id: pilgrimId,
    assigned_at: '2026-09-12T00:00:00Z',
    pilgrim: { room_type_booked: roomTypeBooked } as RoomAssignment['pilgrim'],
  };
}

describe('countBedOccupants', () => {
  it('counts only the occupants whose booking names a room type', () => {
    const assignments = [
      assignment('p1', '2-persoons'),
      assignment('p2', '2-persoons'),
      assignment('p3', null),
    ];

    expect(countBedOccupants(assignments)).toBe(2);
  });

  it('counts nothing for an empty room', () => {
    expect(countBedOccupants([])).toBe(0);
  });
});

const TWO_PILGRIMS_AND_A_GUIDE = 3;

function guideAssignment(guideId: string): RoomGuideAssignment {
  return {
    id: `guide-assignment-${guideId}`,
    guide_id: guideId,
    assigned_at: '2026-12-13T00:00:00Z',
  };
}

// Card #680: a guide placed in a room takes a bed, like a bed-taking pilgrim.
describe('countRoomGuides', () => {
  it('counts the guides placed in the room', () => {
    const room = { guide_assignments: [guideAssignment('g1'), guideAssignment('g2')] };

    expect(countRoomGuides(room)).toBe(2);
  });

  it('is zero for a room without guide assignments, also when the key is missing', () => {
    expect(countRoomGuides({ guide_assignments: [] })).toBe(0);
    expect(countRoomGuides({})).toBe(0);
  });
});

describe('countBedsTaken', () => {
  it('is the bed-taking pilgrims plus the guides', () => {
    const room = {
      assignments: [assignment('p1', '3-persoons'), assignment('p2', '3-persoons')],
      guide_assignments: [guideAssignment('g1')],
    };

    expect(countBedsTaken(room)).toBe(TWO_PILGRIMS_AND_A_GUIDE);
  });

  it('does not count a bedless pilgrim, but still counts the guide', () => {
    const room = {
      assignments: [assignment('baby', null)],
      guide_assignments: [guideAssignment('g1')],
    };

    expect(countBedsTaken(room)).toBe(1);
  });

  it('equals the bed-taking pilgrims when no guide is placed', () => {
    const room = { assignments: [assignment('p1', '2-persoons'), assignment('p2', null)] };

    expect(countBedsTaken(room)).toBe(countBedOccupants(room.assignments));
  });

  it('counts a room that holds only guides', () => {
    expect(countBedsTaken({ guide_assignments: [guideAssignment('g1')] })).toBe(1);
  });

  it('counts an Organisator (app) in the room as a bed (#869)', () => {
    const staff = { id: 'roa-1', user_id: 'u-1', assigned_at: '' };
    const room = { guide_assignments: [guideAssignment('g1')], organizer_assignments: [staff] };

    expect(countBedsTaken(room)).toBe(2);
  });

  it('is zero for an empty room', () => {
    expect(countBedsTaken({})).toBe(0);
  });
});

describe('bedlessPersonTypeLabels', () => {
  it('returns the booked label of every occupant without a bed', () => {
    const assignments = [
      assignment('p1', '3-persoons'),
      assignment('p2', null),
      assignment('p3', null),
    ];
    const labels = new Map([
      ['p1', 'Volwassenen'],
      ['p2', "Baby's"],
      ['p3', 'Kinderen zonder bed'],
    ]);

    expect(bedlessPersonTypeLabels(assignments, labels)).toEqual(["Baby's", 'Kinderen zonder bed']);
  });

  it('yields an empty label for an occupant missing from the map', () => {
    expect(bedlessPersonTypeLabels([assignment('p1', null)], new Map())).toEqual(['']);
  });

  it('yields an empty label when the booking stored no person type', () => {
    const labels = new Map<string, string | null>([['p1', null]]);

    expect(bedlessPersonTypeLabels([assignment('p1', null)], labels)).toEqual(['']);
  });
});

describe('personTypeSingularName', () => {
  it('resolves the configured singular label', () => {
    expect(personTypeSingularName("Baby's", PERSON_TYPES)).toBe('Baby');
  });

  it('matches the person type case-insensitively', () => {
    expect(personTypeSingularName('kinderen zonder bed', PERSON_TYPES)).toBe('Kind zonder bed');
  });

  it('keeps an unknown label verbatim', () => {
    expect(personTypeSingularName('Oma', PERSON_TYPES)).toBe('Oma');
  });

  it('falls back to the neutral wording when there is no label', () => {
    expect(personTypeSingularName(null, PERSON_TYPES)).toBe('Persoon zonder bed');
  });
});

describe('buildBedlessOccupancySuffix', () => {
  it('is empty when every occupant uses a bed', () => {
    expect(buildBedlessOccupancySuffix([], PERSON_TYPES)).toBe('');
  });

  it('names a single bedless occupant with the singular label', () => {
    expect(buildBedlessOccupancySuffix(["Baby's"], PERSON_TYPES)).toBe('+ 1 Baby');
  });

  it('joins two person types with "en" instead of the hardcoded baby wording', () => {
    expect(buildBedlessOccupancySuffix(["Baby's", 'Kinderen zonder bed'], PERSON_TYPES)).toBe(
      '+ 1 Baby en 1 Kind zonder bed',
    );
  });

  it('uses the plural name when a person type occurs more than once', () => {
    expect(buildBedlessOccupancySuffix(["Baby's", "Baby's"], PERSON_TYPES)).toBe("+ 2 Baby's");
  });

  it('comma-separates three or more person types', () => {
    expect(
      buildBedlessOccupancySuffix(["Baby's", 'Kinderen zonder bed', 'Oma'], PERSON_TYPES),
    ).toBe('+ 1 Baby, 1 Kind zonder bed en 1 Oma');
  });

  it('groups occupants of the same person type together', () => {
    expect(
      buildBedlessOccupancySuffix(["Baby's", 'Kinderen zonder bed', "Baby's"], PERSON_TYPES),
    ).toBe("+ 2 Baby's en 1 Kind zonder bed");
  });

  it('falls back to the neutral wording for unlabeled occupants', () => {
    expect(buildBedlessOccupancySuffix([''], PERSON_TYPES)).toBe('+ 1 Persoon zonder bed');
    expect(buildBedlessOccupancySuffix(['', ''], PERSON_TYPES)).toBe('+ 2 Personen zonder bed');
  });

  it('keeps an unknown label verbatim in both numbers', () => {
    expect(buildBedlessOccupancySuffix(['Oma', 'Oma'], PERSON_TYPES)).toBe('+ 2 Oma');
  });
});
