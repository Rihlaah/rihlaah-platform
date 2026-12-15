import { formatGuideName } from '@/lib/helpers/group-guides';
import { dutchText } from '@/lib/i18n/dutch-text';
import { countBedsTaken } from '@/lib/utils/room-occupancy-label';

import type { Translate } from '@/lib/i18n/translate';
import type {
  GroupGuide,
  RoomAvailability,
  RoomGuideAssignment,
  TripWithDetails,
} from '@/lib/types';

/**
 * The guides placed in one room (card #680), embedded through the table's own foreign keys:
 * room_guide_assignments.room_availability_id and room_guide_assignments.guide_id. Never embed the
 * guides many-to-many (guides!room_guide_assignments): the table is a junction between
 * room_availability and guides, so PostgREST answers 300 (PGRST201) when the path is ambiguous.
 */
export const ROOM_GUIDE_ASSIGNMENTS_EMBED =
  'guide_assignments:room_guide_assignments(id, guide_id, assigned_at, guide:guides(id, first_name, last_name, gender))';

// Card #703: the Dutch texts come from the nl catalog; a screen shows a reason in its own
// language through disabledReasonText.
const dutchEditText = dutchText('trips.rooms.edit');
export const SELECT_ROOM_FIRST_REASON = dutchEditText('selectRoomFirst');
export const ROOM_FULL_REASON = dutchEditText('roomFull');
export const UNKNOWN_GUIDE_NAME = dutchText('trips.rooms.edit.guides')('unknownName');

type TripWithGuides = Pick<TripWithDetails, 'begeleider' | 'groups'>;

function compareGuideNames(first: GroupGuide, second: GroupGuide): number {
  return formatGuideName(first).localeCompare(formatGuideName(second), 'nl');
}

/**
 * The guides of a trip: its lead guide and every guide of its groups, once each, sorted by name.
 * Same rule as the database (`fn_guide_is_on_trip`).
 */
export function collectTripGuides(trip: TripWithGuides | null | undefined): GroupGuide[] {
  const guidesById = new Map<string, GroupGuide>();
  const lead = trip?.begeleider;
  if (lead) {
    guidesById.set(lead.id, lead);
  }
  for (const group of trip?.groups ?? []) {
    for (const guide of group.guides ?? []) {
      guidesById.set(guide.id, guide);
    }
  }
  return [...guidesById.values()].sort(compareGuideNames);
}

/** A guide of the trip and the room of this hotel they sit in, if any. */
export interface TripGuideEntry {
  guide: GroupGuide;
  room: Pick<RoomAvailability, 'id' | 'room_number'> | null;
  /** The room_guide_assignments row, to take the guide out of the room again. */
  assignmentId: string | null;
}

type GuidePlacement = Pick<TripGuideEntry, 'room' | 'assignmentId'>;

const NOT_PLACED: GuidePlacement = { room: null, assignmentId: null };

function findGuidePlacement(guideId: string, rooms: RoomAvailability[]): GuidePlacement {
  for (const room of rooms) {
    const assignment = room.guide_assignments?.find((candidate) => candidate.guide_id === guideId);
    if (assignment) {
      return { room: { id: room.id, room_number: room.room_number }, assignmentId: assignment.id };
    }
  }
  return NOT_PLACED;
}

export function buildTripGuideEntries(
  guides: GroupGuide[],
  rooms: RoomAvailability[],
): TripGuideEntry[] {
  return guides.map((guide) => ({ guide, ...findGuidePlacement(guide.id, rooms) }));
}

export type GuideRoomActionKind = 'add' | 'move' | 'in-selected-room';

export interface GuideRoomAction {
  kind: GuideRoomActionKind;
  /** Why the action is unavailable right now; null when the organiser can use it. */
  disabledReason: string | null;
}

function resolveDisabledReason(selectedRoom: RoomAvailability | null): string | null {
  if (!selectedRoom) {
    return SELECT_ROOM_FIRST_REASON;
  }
  return countBedsTaken(selectedRoom) >= selectedRoom.places ? ROOM_FULL_REASON : null;
}

/**
 * What the organiser can do with a guide for the selected room: add (no room yet), move (in
 * another room of the hotel) or nothing (already in the selected room). A guide takes a bed, so a
 * full room blocks add and move.
 */
export function resolveGuideRoomAction(
  entry: TripGuideEntry,
  selectedRoom: RoomAvailability | null,
): GuideRoomAction {
  if (selectedRoom && entry.room?.id === selectedRoom.id) {
    return { kind: 'in-selected-room', disabledReason: null };
  }
  return {
    kind: entry.room ? 'move' : 'add',
    disabledReason: resolveDisabledReason(selectedRoom),
  };
}

/** The name shown for a guide placed in a room: the embedded guide, else the trip's guide. */
export function guideAssignmentName(
  assignment: RoomGuideAssignment,
  tripGuides: GroupGuide[],
  unknownName: string = UNKNOWN_GUIDE_NAME,
): string {
  const guide =
    assignment.guide ?? tripGuides.find((candidate) => candidate.id === assignment.guide_id);
  return (guide ? formatGuideName(guide) : '') || unknownName;
}

/** A disabledReason in the language of `translate` (keys of trips.rooms.edit). */
export function disabledReasonText(reason: string, translate: Translate): string {
  if (reason === SELECT_ROOM_FIRST_REASON) {
    return translate('selectRoomFirst');
  }
  return reason === ROOM_FULL_REASON ? translate('roomFull') : reason;
}
