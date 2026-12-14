import { useTranslations } from 'next-intl';

import { guideAssignmentName } from '@/lib/helpers/room-guides';

import GuideBadge from './GuideBadge';

import type { GroupGuide, RoomAssignment, RoomGuideAssignment } from '@/lib/types';

interface RoomOccupantNamesProps {
  assignments: RoomAssignment[];
  guideAssignments: RoomGuideAssignment[];
  /** Fallback names for a guide whose embed came back empty. */
  tripGuides?: GroupGuide[];
}

function separatorAfter(index: number, total: number): string {
  return index < total - 1 ? ', ' : '';
}

/**
 * The names of everyone in a room, comma-separated: the pilgrims first, then the guides with the
 * guide badge (card #680).
 */
export default function RoomOccupantNames({
  assignments,
  guideAssignments,
  tripGuides = [],
}: RoomOccupantNamesProps) {
  const translate = useTranslations('trips.rooms.edit.guides');
  const total = assignments.length + guideAssignments.length;
  return (
    <>
      {assignments.map((assignment, index) => (
        <span key={assignment.id}>
          {assignment.pilgrim?.first_name} {assignment.pilgrim?.last_name}
          {separatorAfter(index, total)}
        </span>
      ))}
      {guideAssignments.map((guideAssignment, index) => (
        <span key={guideAssignment.id}>
          {guideAssignmentName(guideAssignment, tripGuides, translate('unknownName'))}
          <GuideBadge />
          {separatorAfter(assignments.length + index, total)}
        </span>
      ))}
    </>
  );
}
