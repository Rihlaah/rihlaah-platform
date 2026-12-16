import { describe, expect, it } from 'vitest';

import {
  buildTripGuideEntries,
  collectTripGuides,
  disabledReasonText,
  guideAssignmentName,
  resolveGuideRoomAction,
  ROOM_FULL_REASON,
  ROOM_GUIDE_ASSIGNMENTS_EMBED,
  SELECT_ROOM_FIRST_REASON,
  UNKNOWN_GUIDE_NAME,
} from '@/lib/helpers/room-guides';

import type { GroupGuide, RoomAvailability, RoomGuideAssignment } from '@/lib/types';

/**
 * Card #680: the guides of a trip (lead guide + guides of its groups) and where they sit in the
 * rooms of one hotel.
 */

const AMINA: GroupGuide = { id: 'g-amina', first_name: 'Amina', last_name: 'Bakker' };
const YUSUF: GroupGuide = { id: 'g-yusuf', first_name: 'Yusuf', last_name: 'Aydin' };
const ZAINAB: GroupGuide = { id: 'g-zainab', first_name: 'Zainab', last_name: 'Chaoui' };

function guideAssignment(id: string, guideId: string): RoomGuideAssignment {
  return { id, guide_id: guideId, assigned_at: '2026-12-13T00:00:00Z' };
}

function room(
  id: string,
  roomNumber: string,
  extra: Partial<RoomAvailability> = {},
): RoomAvailability {
  return {
    id,
    accommodation_id: 'acc-1',
    room_number: roomNumber,
    room_type: '2-persoons',
    places: 2,
    is_available: true,
    created_at: '',
    updated_at: '',
    ...extra,
  };
}

describe('collectTripGuides', () => {
  it('lists the lead guide and the guides of every group once, sorted by name', () => {
    const trip = {
      begeleider: ZAINAB,
      groups: [{ guides: [AMINA, YUSUF] }, { guides: [AMINA] }],
    };

    expect(collectTripGuides(trip as never)).toEqual([AMINA, YUSUF, ZAINAB]);
  });

  it('lists a lead guide who is also a group guide only once', () => {
    const trip = { begeleider: AMINA, groups: [{ guides: [AMINA] }] };

    expect(collectTripGuides(trip as never)).toEqual([AMINA]);
  });

  it('works for a trip with only a lead guide', () => {
    expect(collectTripGuides({ begeleider: YUSUF, groups: [] } as never)).toEqual([YUSUF]);
  });

  it('works for a trip with groups that have no guides and no lead guide', () => {
    expect(collectTripGuides({ groups: [{}, { guides: [] }] } as never)).toEqual([]);
  });

  it('is empty while the trip is loading', () => {
    expect(collectTripGuides(null)).toEqual([]);
    expect(collectTripGuides(undefined)).toEqual([]);
  });
});

describe('buildTripGuideEntries', () => {
  it('names the room of this hotel a guide sits in, and the assignment to remove', () => {
    const rooms = [
      room('r1', '101', { guide_assignments: [guideAssignment('rga-1', AMINA.id)] }),
      room('r2', '102'),
    ];

    const entries = buildTripGuideEntries([AMINA, YUSUF], rooms);

    expect(entries).toEqual([
      { guide: AMINA, room: { id: 'r1', room_number: '101' }, assignmentId: 'rga-1' },
      { guide: YUSUF, room: null, assignmentId: null },
    ]);
  });

  it('treats a room without a guide_assignments key as having no guides', () => {
    expect(buildTripGuideEntries([AMINA], [room('r1', '101')])).toEqual([
      { guide: AMINA, room: null, assignmentId: null },
    ]);
  });

  it('keeps the order of the guides it is given', () => {
    const entries = buildTripGuideEntries([ZAINAB, AMINA], []);

    expect(entries.map((entry) => entry.guide.id)).toEqual([ZAINAB.id, AMINA.id]);
  });
});

describe('resolveGuideRoomAction', () => {
  const unplaced = { guide: AMINA, room: null, assignmentId: null };
  const inRoomOne = { guide: AMINA, room: { id: 'r1', room_number: '101' }, assignmentId: 'rga-1' };

  it('offers add for a guide without a room when the selected room has a bed', () => {
    expect(resolveGuideRoomAction(unplaced, room('r2', '102'))).toEqual({
      kind: 'add',
      disabledReason: null,
    });
  });

  it('offers move for a guide who sits in another room of the hotel', () => {
    expect(resolveGuideRoomAction(inRoomOne, room('r2', '102'))).toEqual({
      kind: 'move',
      disabledReason: null,
    });
  });

  it('offers nothing for a guide who already sits in the selected room', () => {
    expect(resolveGuideRoomAction(inRoomOne, room('r1', '101'))).toEqual({
      kind: 'in-selected-room',
      disabledReason: null,
    });
  });

  it('asks for a room first when none is selected', () => {
    expect(resolveGuideRoomAction(unplaced, null)).toEqual({
      kind: 'add',
      disabledReason: 'Selecteer eerst een kamer',
    });
    expect(resolveGuideRoomAction(inRoomOne, null)).toEqual({
      kind: 'move',
      disabledReason: 'Selecteer eerst een kamer',
    });
  });

  it('disables add when the selected room is full: a guide takes a bed', () => {
    const full = room('r2', '102', {
      guide_assignments: [guideAssignment('rga-9', YUSUF.id), guideAssignment('rga-8', ZAINAB.id)],
    });

    expect(resolveGuideRoomAction(unplaced, full)).toEqual({
      kind: 'add',
      disabledReason: 'Kamer is vol',
    });
  });

  it('disables move when the target room is full', () => {
    const full = room('r2', '102', {
      guide_assignments: [guideAssignment('rga-9', YUSUF.id), guideAssignment('rga-8', ZAINAB.id)],
    });

    expect(resolveGuideRoomAction(inRoomOne, full)).toEqual({
      kind: 'move',
      disabledReason: 'Kamer is vol',
    });
  });
});

describe('guideAssignmentName', () => {
  it('uses the embedded guide', () => {
    const assignment = { ...guideAssignment('rga-1', AMINA.id), guide: { ...AMINA, gender: null } };

    expect(guideAssignmentName(assignment, [])).toBe('Amina Bakker');
  });

  it('falls back to the guides of the trip when the embed is empty', () => {
    expect(guideAssignmentName(guideAssignment('rga-1', YUSUF.id), [YUSUF])).toBe('Yusuf Aydin');
  });

  it('names an unknown guide neutrally', () => {
    expect(guideAssignmentName(guideAssignment('rga-1', 'g-x'), [])).toBe('Begeleider');
  });
});

describe('ROOM_GUIDE_ASSIGNMENTS_EMBED', () => {
  it('embeds through the table own foreign keys, never guides!room_guide_assignments', () => {
    expect(ROOM_GUIDE_ASSIGNMENTS_EMBED).not.toContain('guides!');
    expect(
      ROOM_GUIDE_ASSIGNMENTS_EMBED.startsWith('guide_assignments:room_guide_assignments('),
    ).toBe(true);
  });
});

describe('disabledReasonText', () => {
  it('keeps the Dutch reasons tied to the nl catalog', () => {
    expect(SELECT_ROOM_FIRST_REASON).toBe('Selecteer eerst een kamer');
    expect(ROOM_FULL_REASON).toBe('Kamer is vol');
    expect(UNKNOWN_GUIDE_NAME).toBe('Begeleider');
  });

  it('shows a reason in the language of the translator', () => {
    const translate = (key: string) => `[${key}]`;
    expect(disabledReasonText(SELECT_ROOM_FIRST_REASON, translate)).toBe('[selectRoomFirst]');
    expect(disabledReasonText(ROOM_FULL_REASON, translate)).toBe('[roomFull]');
    expect(disabledReasonText('Iets anders', translate)).toBe('Iets anders');
  });
});
