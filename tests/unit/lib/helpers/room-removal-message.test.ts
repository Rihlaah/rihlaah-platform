import { describe, expect, it } from 'vitest';

import { buildRoomRemovalMessage } from '@/lib/helpers/room-removal-message';

import type { RoomGuideAssignment } from '@/lib/types';

/**
 * Card #680: the "Kamers verwijderen?" warning of the availability editor names the guides whose
 * placement lapses with the removed rooms. Without guides the text is what it was before.
 */

function guide(id: string, firstName: string, lastName: string): RoomGuideAssignment {
  return {
    id: `rga-${id}`,
    guide_id: id,
    assigned_at: '',
    guide: { id, first_name: firstName, last_name: lastName, gender: null },
  };
}

describe('buildRoomRemovalMessage', () => {
  it('keeps the original text for rooms that hold only pilgrims', () => {
    const message = buildRoomRemovalMessage({
      affectedRooms: [{ room_number: '101', room_type: '2-persoons', assignments: [{}] }],
      totalAffectedPilgrims: 1,
    });

    expect(message).toBe(
      'De volgende kamers worden verwijderd: Kamer 101 (2-persoons). 1 pelgrim wordt uit de kamer gehaald.',
    );
  });

  it('keeps the original fallbacks when nothing is known', () => {
    expect(buildRoomRemovalMessage(null)).toBe(
      'De volgende kamers worden verwijderd: Onbekend. 0 pelgrims worden uit hun kamer gehaald.',
    );
  });

  it('names the guide of a room that holds only a guide, without a pelgrims sentence', () => {
    const message = buildRoomRemovalMessage({
      affectedRooms: [
        {
          room_number: '102',
          room_type: '2-persoons',
          guide_assignments: [guide('g1', 'Amina', 'Bakker')],
        },
      ],
      totalAffectedPilgrims: 0,
    });

    expect(message).toBe(
      'De volgende kamers worden verwijderd: Kamer 102 (2-persoons). In kamer 102 staat begeleider Amina Bakker. Als je de kamer verwijdert, vervalt deze plaatsing.',
    );
  });

  it('keeps the pelgrims sentence and adds the guide sentence for a mixed room', () => {
    const message = buildRoomRemovalMessage({
      affectedRooms: [
        {
          room_number: '103',
          room_type: '2-persoons',
          assignments: [{}],
          guide_assignments: [guide('g1', 'Amina', 'Bakker')],
        },
      ],
      totalAffectedPilgrims: 1,
    });

    expect(message).toBe(
      'De volgende kamers worden verwijderd: Kamer 103 (2-persoons). 1 pelgrim wordt uit de kamer gehaald. In kamer 103 staat begeleider Amina Bakker. Als je de kamer verwijdert, vervalt deze plaatsing.',
    );
  });

  it('writes one sentence per room and uses the plural for two guides in a room', () => {
    const message = buildRoomRemovalMessage({
      affectedRooms: [
        {
          room_number: '104',
          room_type: '3-persoons',
          guide_assignments: [guide('g1', 'Amina', 'Bakker'), guide('g2', 'Yusuf', 'Aydin')],
        },
        {
          room_number: '105',
          room_type: '3-persoons',
          guide_assignments: [guide('g3', 'Zainab', 'Chaoui')],
        },
      ],
      totalAffectedPilgrims: 0,
    });

    expect(message).toContain(
      'In kamer 104 staan begeleiders Amina Bakker en Yusuf Aydin. Als je de kamer verwijdert, vervallen deze plaatsingen.',
    );
    expect(message).toContain(
      'In kamer 105 staat begeleider Zainab Chaoui. Als je de kamer verwijdert, vervalt deze plaatsing.',
    );
  });

  it('falls back to a neutral name when the guide embed is missing', () => {
    const bare: RoomGuideAssignment = { id: 'rga-x', guide_id: 'gx', assigned_at: '' };

    const message = buildRoomRemovalMessage({
      affectedRooms: [{ room_number: '106', room_type: '1-persoons', guide_assignments: [bare] }],
      totalAffectedPilgrims: 0,
    });

    expect(message).toContain('In kamer 106 staat begeleider Begeleider.');
  });
});

describe('a room with an Organisator (app) (#869)', () => {
  const staff = {
    id: 'roa-1',
    user_id: 'u-1',
    assigned_at: '',
    organizer: { id: 'u-1', first_name: 'Nora', last_name: 'Said' },
  };
  const room = { room_number: '103', room_type: '2-persoons', organizer_assignments: [staff] };

  it('warns that the placement lapses, without a pelgrims sentence', () => {
    const message = buildRoomRemovalMessage({ affectedRooms: [room], totalAffectedPilgrims: 0 });

    expect(message).toContain(
      'In kamer 103 staat medewerker Nora Said. Als je de kamer verwijdert, vervalt deze plaatsing.',
    );
    expect(message).not.toContain('pelgrim');
  });
});
