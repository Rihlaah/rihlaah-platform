import { describe, expect, it } from 'vitest';

import {
  collectTripGuides,
  guideAssignmentName,
  ROOM_GUIDE_ASSIGNMENTS_EMBED,
} from '@/lib/helpers/room-guides';

import type { GroupGuide, RoomGuideAssignment } from '@/lib/types';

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
