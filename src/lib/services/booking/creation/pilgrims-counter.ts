import { countRoomPersons } from '../pricing';

import type { PersonTypeConfig } from '@/lib/types/person-type';

type TravelerCounts = Record<string, number>;

/**
 * Pilgrims are the travelers whose person type occupies a room place. The
 * CSV import passes its own row count, which wins: those totals stay
 * CSV-driven and are never recomputed here.
 */
export function calculatePilgrimsCount(
  explicitCount: number | undefined,
  travelers: TravelerCounts | undefined,
  personTypes: PersonTypeConfig[],
): number {
  if (explicitCount) {
    return explicitCount;
  }

  if (!travelers) {
    return 0;
  }

  return countRoomPersons(travelers, personTypes);
}
