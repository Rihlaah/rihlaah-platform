import { guideAssignmentName } from '@/lib/helpers/room-guides';
import { roomOrganizerNames } from '@/lib/helpers/room-organizers';
import { dutchText } from '@/lib/i18n/dutch-text';
import { formatList } from '@/lib/i18n/format';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';
import type { RoomGuideAssignment, RoomOrganizerAssignment } from '@/lib/types';

/** A room the availability editor is about to delete, with the people who sit in it. */
export interface RoomRemovalRoom {
  room_number: string;
  room_type: string;
  assignments?: unknown[];
  guide_assignments?: RoomGuideAssignment[];
  organizer_assignments?: RoomOrganizerAssignment[];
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

/** The same sentence for the "Organisator (app)" persons of the room (card #869). */
function describeLapsingStaff(
  room: RoomRemovalRoom,
  translate: Translate,
  locale: EnabledLocale,
): string | null {
  const staff = roomOrganizerNames(room, translate('unknownStaff'));
  if (staff.length === 0) {
    return null;
  }
  const key = staff.length === 1 ? 'oneStaff' : 'manyStaff';
  return translate(key, { number: room.room_number, names: formatList(staff, locale) });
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
  const lapsing = rooms
    .flatMap((room) => [
      describeLapsingGuides(room, translate, locale),
      describeLapsingStaff(room, translate, locale),
    ])
    .filter((text) => text !== null);
  const sentences = [
    translate('lead', {
      rooms: rooms.map((room) => describeRoom(room, translate)).join(', ') || translate('unknown'),
    }),
  ];
  if (pilgrimCount > 0 || lapsing.length === 0) {
    sentences.push(translate('pilgrimsRemoved', { count: pilgrimCount }));
  }
  return [...sentences, ...lapsing].join(' ');
}
