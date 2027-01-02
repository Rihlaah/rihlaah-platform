import { dutchText } from '@/lib/i18n/dutch-text';
import { formatList } from '@/lib/i18n/format';
import { personTypeByName } from '@/lib/services/booking/pricing/person-type-lookup';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';
import type { RoomAssignment, RoomAvailability } from '@/lib/types';
import type { PersonTypeConfig } from '@/lib/types/person-type';

const dutchOccupancyText = dutchText('trips.rooms.occupancy');

interface OccupantGroup {
  personTypeLabel: string;
  count: number;
}

/** An occupant uses a bed when their trip booking names a room type. */
function usesBed(assignment: RoomAssignment): boolean {
  return Boolean(assignment.pilgrim?.room_type_booked);
}

export function countBedOccupants(assignments: RoomAssignment[]): number {
  return assignments.filter(usesBed).length;
}

/** Card #680: guides placed in the room. */
export function countRoomGuides(room: Pick<RoomAvailability, 'guide_assignments'>): number {
  return (room.guide_assignments ?? []).length;
}

/** Beds taken in a room: the bed-taking pilgrims, and each guide and app organizer. */
export function countBedsTaken(
  room: Pick<RoomAvailability, 'assignments' | 'guide_assignments' | 'organizer_assignments'>,
): number {
  const organizers = (room.organizer_assignments ?? []).length;
  return countBedOccupants(room.assignments ?? []) + countRoomGuides(room) + organizers;
}

/**
 * The booked person-type label of every occupant that takes no bed, in room
 * order. An occupant missing from the map yields `''` (unlabeled).
 */
export function bedlessPersonTypeLabels(
  assignments: RoomAssignment[],
  personTypeLabelByPilgrimId: ReadonlyMap<string, string | null>,
): string[] {
  return assignments
    .filter((assignment) => !usesBed(assignment))
    .map((assignment) => personTypeLabelByPilgrimId.get(assignment.pilgrim_id)?.trim() ?? '');
}

function groupByPersonTypeLabel(personTypeLabels: string[]): OccupantGroup[] {
  const counts = new Map<string, number>();
  for (const personTypeLabel of personTypeLabels) {
    counts.set(personTypeLabel, (counts.get(personTypeLabel) ?? 0) + 1);
  }
  return [...counts].map(([personTypeLabel, count]) => ({ personTypeLabel, count }));
}

/**
 * The configured singular name for a booked person-type label — `Baby's` is
 * shown as `Baby`. An unknown label stays verbatim; a missing one falls back
 * to the neutral wording.
 */
export function personTypeSingularName(
  personTypeLabel: string | null | undefined,
  personTypes: PersonTypeConfig[],
  translate: Translate = dutchOccupancyText,
): string {
  const label = personTypeLabel?.trim() ?? '';
  if (!label) {
    return translate('unlabeledSingular');
  }
  const personType = personTypeByName(personTypes, label);
  return personType?.label_singular ?? personType?.name ?? label;
}

/** Singular from `label_singular`, plural from `name`; an unknown label stays verbatim. */
function nameGroup(
  group: OccupantGroup,
  personTypes: PersonTypeConfig[],
  translate: Translate,
): string {
  if (group.count === 1) {
    return personTypeSingularName(group.personTypeLabel, personTypes, translate);
  }
  if (!group.personTypeLabel) {
    return translate('unlabeledPlural');
  }
  return personTypeByName(personTypes, group.personTypeLabel)?.name ?? group.personTypeLabel;
}

/**
 * The "+ …" suffix behind a room's bed occupancy, naming the occupants that
 * take no bed by the person type they actually booked — e.g. "+ 1 Baby en
 * 1 Kind zonder bed". Empty when every occupant uses a bed.
 */
export function buildBedlessOccupancySuffix(
  personTypeLabels: string[],
  personTypes: PersonTypeConfig[],
  language: { translate: Translate; locale: EnabledLocale } = {
    translate: dutchOccupancyText,
    locale: 'nl',
  },
): string {
  if (personTypeLabels.length === 0) {
    return '';
  }
  const groupNames = groupByPersonTypeLabel(personTypeLabels).map(
    (group) => `${group.count} ${nameGroup(group, personTypes, language.translate)}`,
  );
  return `+ ${formatList(groupNames, language.locale)}`;
}
