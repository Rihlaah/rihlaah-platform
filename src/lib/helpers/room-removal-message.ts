import { guideAssignmentName } from '@/lib/helpers/room-guides';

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

function joinNames(names: string[]): string {
  const last = names[names.length - 1];
  return names.length === 1 ? last : `${names.slice(0, -1).join(', ')} en ${last}`;
}

/** "In kamer 101 staat gids X. Als je de kamer verwijdert, vervalt deze plaatsing." */
function describeLapsingGuides(room: RoomRemovalRoom): string | null {
  const guideAssignments = room.guide_assignments ?? [];
  if (guideAssignments.length === 0) {
    return null;
  }
  const names = joinNames(
    guideAssignments.map((assignment) => guideAssignmentName(assignment, [])),
  );
  if (guideAssignments.length === 1) {
    return `In kamer ${room.room_number} staat gids ${names}. Als je de kamer verwijdert, vervalt deze plaatsing.`;
  }
  return `In kamer ${room.room_number} staan gidsen ${names}. Als je de kamer verwijdert, vervallen deze plaatsingen.`;
}

function describeRoom(room: RoomRemovalRoom): string {
  return `Kamer ${room.room_number} (${room.room_type})`;
}

/**
 * The confirmation text of the availability editor when lowering a room count removes rooms
 * that are not empty. Pilgrims are put back in the list of unplaced pilgrims; a guide has no such
 * list, so the text says that the placement lapses (card #680).
 */
export function buildRoomRemovalMessage(summary: RoomRemovalSummary | null): string {
  const rooms = summary?.affectedRooms ?? [];
  const pilgrimCount = summary?.totalAffectedPilgrims || 0;
  const guideSentences = rooms.map(describeLapsingGuides).filter((text) => text !== null);
  const sentences = [
    `De volgende kamers worden verwijderd: ${rooms.map(describeRoom).join(', ') || 'Onbekend'}.`,
  ];
  if (pilgrimCount > 0 || guideSentences.length === 0) {
    sentences.push(`${pilgrimCount} pelgrims worden uit hun kamer gehaald.`);
  }
  return [...sentences, ...guideSentences].join(' ');
}
