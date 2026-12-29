import { guideAssignmentName } from '@/lib/helpers/room-guides';
import { dutchText } from '@/lib/i18n/dutch-text';
import { formatList } from '@/lib/i18n/format';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';
import type { RoomGuideAssignment } from '@/lib/types';

/** A room the availability editor is about to delete, with the people who sit in it. */
export interface RoomRemovalRoom {
  room_number: string;
  room_type: string;
  assignments?: unknown[];
  guide_assignments?: RoomGuideAssignment[];
}

export interface RoomRemovalSummary {
  affectedRooms?: RoomRemovalRoom[];
  totalAffectedPilgrims?: number;
}

/** "In kamer 101 staat begeleider X. Als je de kamer verwijdert, vervalt deze plaatsing." */
function describeLapsingGuides(
  room: RoomRemovalRoom,
  translate: Translate,
  locale: EnabledLocale,
): string | null {
  const guideAssignments = room.guide_assignments ?? [];
  if (guideAssignments.length === 0) {
    return null;
  }
  const names = formatList(
    guideAssignments.map((assignment) =>
      guideAssignmentName(assignment, [], translate('unknownGuide')),
    ),
    locale,
  );
  const key = guideAssignments.length === 1 ? 'oneGuide' : 'manyGuides';
  return translate(key, { number: room.room_number, names });
}

function describeRoom(room: RoomRemovalRoom, translate: Translate): string {
  return translate('room', { number: room.room_number, type: room.room_type });
}

/**
 * The confirmation text of the availability editor when lowering a room count removes rooms
 * that are not empty. Pilgrims are put back in the list of unplaced pilgrims; a guide has no such
 * list, so the text says that the placement lapses (card #680).
 */
export function buildRoomRemovalMessage(
  summary: RoomRemovalSummary | null,
  translate: Translate = dutchText('trips.rooms.removal'),
  locale: EnabledLocale = 'nl',
): string {
  const rooms = summary?.affectedRooms ?? [];
  const pilgrimCount = summary?.totalAffectedPilgrims || 0;
  const guideSentences = rooms
    .map((room) => describeLapsingGuides(room, translate, locale))
    .filter((text) => text !== null);
  const sentences = [
    translate('lead', {
      rooms: rooms.map((room) => describeRoom(room, translate)).join(', ') || translate('unknown'),
    }),
  ];
  if (pilgrimCount > 0 || guideSentences.length === 0) {
    sentences.push(translate('pilgrimsRemoved', { count: pilgrimCount }));
  }
  return [...sentences, ...guideSentences].join(' ');
}
