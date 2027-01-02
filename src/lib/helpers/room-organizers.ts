import { dutchText } from '@/lib/i18n/dutch-text';

import type { RoomAvailability, RoomOrganizerAssignment } from '@/lib/types';

/**
 * The "Organisator (app)" persons placed in one room (card #869). The table has two foreign keys
 * to users (user_id and assigned_by), so the embed names the one it follows.
 */
export const ROOM_ORGANIZER_ASSIGNMENTS_EMBED =
  'organizer_assignments:room_organizer_assignments(id, user_id, assigned_at, organizer:users!room_organizer_assignments_user_id_fkey(id, first_name, last_name))';

export const UNKNOWN_STAFF_NAME = dutchText('trips.rooms.edit.staff')('unknownName');

export function organizerAssignmentName(
  assignment: RoomOrganizerAssignment,
  unknownName: string = UNKNOWN_STAFF_NAME,
): string {
  const person = assignment.organizer;
  return `${person?.first_name ?? ''} ${person?.last_name ?? ''}`.trim() || unknownName;
}

/** The names of the "Organisator (app)" persons in a room. */
export function roomOrganizerNames(
  room: Pick<RoomAvailability, 'organizer_assignments'>,
  unknownName?: string,
): string[] {
  return (room.organizer_assignments ?? []).map((entry) =>
    organizerAssignmentName(entry, unknownName),
  );
}
