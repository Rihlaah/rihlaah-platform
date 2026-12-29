import { formatGuideName } from '@/lib/helpers/group-guides';
import { dutchText } from '@/lib/i18n/dutch-text';

import type { GroupGuide, RoomGuideAssignment, TripWithDetails } from '@/lib/types';

/**
 * The guides placed in one room (card #680), embedded through the table's own foreign keys:
 * room_guide_assignments.room_availability_id and room_guide_assignments.guide_id. Never embed the
 * guides many-to-many (guides!room_guide_assignments): the table is a junction between
 * room_availability and guides, so PostgREST answers 300 (PGRST201) when the path is ambiguous.
 */
export const ROOM_GUIDE_ASSIGNMENTS_EMBED =
  'guide_assignments:room_guide_assignments(id, guide_id, assigned_at, guide:guides(id, first_name, last_name, gender))';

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
