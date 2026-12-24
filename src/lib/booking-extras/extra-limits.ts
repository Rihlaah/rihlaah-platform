import {
  type ExtraLimitFields,
  isUpgradeExtra,
  maxExtraQuantity,
} from '@/lib/booking-settings/booking-categories';
import { countRoomPersons } from '@/lib/services/booking/pricing/person-counts';

import type { PersonTypeConfig } from '@/lib/types/person-type';

/**
 * Card #795: the maximum per person on the booking pages. A booking holds at
 * most max x number of persons of an extra; every checkout template uses these.
 * Card #802: a hotel upgrade counts only the persons with a bed (a person type
 * with a room place), because the others sleep with the main booker.
 */

export type ExtraSelection = Record<string, number>;

/** The extra behind a selection key, or null when the page does not know it. */
export type ExtraLookup = (key: string) => ExtraLimitFields | null;

export function countAllPersons(travelers: Record<string, number>): number {
  return Object.values(travelers).reduce((total, count) => total + count, 0);
}

export interface ExtraPersons {
  all: number;
  withBed: number;
}

export function countExtraPersons(
  travelers: Record<string, number>,
  personTypes: PersonTypeConfig[],
): ExtraPersons {
  return { all: countAllPersons(travelers), withBed: countRoomPersons(travelers, personTypes) };
}

/** The most of this extra the booking can hold. */
export function extraMaximum(extra: ExtraLimitFields, persons: ExtraPersons): number {
  return maxExtraQuantity(extra, isUpgradeExtra(extra) ? persons.withBed : persons.all);
}

export function canAddExtra(
  extra: ExtraLimitFields,
  quantity: number,
  persons: ExtraPersons,
): boolean {
  return quantity < extraMaximum(extra, persons);
}

function capFor(key: string, findExtra: ExtraLookup, persons: ExtraPersons): number {
  const extra = findExtra(key);
  return extra ? extraMaximum(extra, persons) : Number.POSITIVE_INFINITY;
}

export function stepExtraSelection(
  selected: ExtraSelection,
  change: { key: string; delta: number; findExtra: ExtraLookup; persons: ExtraPersons },
): ExtraSelection {
  const next = Math.max(0, (selected[change.key] ?? 0) + change.delta);
  const cap = capFor(change.key, change.findExtra, change.persons);
  return { ...selected, [change.key]: change.delta > 0 ? Math.min(next, cap) : next };
}

/** Lowers every quantity above its maximum; the same object when nothing changes. */
export function clampExtraSelection(
  selected: ExtraSelection,
  findExtra: ExtraLookup,
  persons: ExtraPersons,
): ExtraSelection {
  const clamped = Object.entries(selected).map(
    ([key, quantity]) =>
      [key, Math.min(quantity, capFor(key, findExtra, persons))] as [string, number],
  );
  const changed = clamped.some(([key, quantity]) => quantity !== selected[key]);
  return changed ? Object.fromEntries(clamped) : selected;
}
