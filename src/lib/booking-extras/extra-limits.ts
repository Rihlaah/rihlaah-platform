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
 * Card #811: a hotel upgrade is booked for the whole booking, so it is a switch and
 * not a counter: its quantity is 0 or the number of persons with a bed.
 */

export type ExtraSelection = Record<string, number>;

/** An extra of the booking page; an upgrade names the stay (standard hotel) it belongs to. */
export interface SelectableExtra extends ExtraLimitFields {
  upgrade_stay_id?: string | null;
}

/** The extra behind a selection key, or null when the page does not know it. */
export type ExtraLookup = (key: string) => SelectableExtra | null;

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

/** Card #811: whether an upgrade can be selected at all; it needs a person with a bed. */
export function canSelectUpgrade(persons: ExtraPersons): boolean {
  return persons.withBed > 0;
}

/** Card #811: the step that switches an upgrade on (everyone with a bed) or off. */
export function upgradeToggleDelta(quantity: number, persons: ExtraPersons): number {
  return quantity > 0 ? -quantity : persons.withBed;
}

interface ExtraStep {
  key: string;
  delta: number;
  findExtra: ExtraLookup;
  persons: ExtraPersons;
}

/** Card #811: a second upgrade hotel of the same stay replaces the first one. */
function switchOffUpgradesOfSameStay(
  selected: ExtraSelection,
  chosen: { key: string; stay: string | null | undefined },
  findExtra: ExtraLookup,
): ExtraSelection {
  if (!chosen.stay) {
    return selected;
  }
  const isOther = (key: string) => {
    const extra = findExtra(key);
    return key !== chosen.key && !!extra && extra.upgrade_stay_id === chosen.stay;
  };
  return Object.fromEntries(
    Object.entries(selected).map(([key, quantity]) => [key, isOther(key) ? 0 : quantity]),
  );
}

function stepUpgradeSelection(
  selected: ExtraSelection,
  change: ExtraStep,
  extra: SelectableExtra,
): ExtraSelection {
  const isOn = change.delta > 0;
  const rest = isOn
    ? switchOffUpgradesOfSameStay(
        selected,
        { key: change.key, stay: extra.upgrade_stay_id },
        change.findExtra,
      )
    : selected;
  return { ...rest, [change.key]: isOn ? change.persons.withBed : 0 };
}

export function stepExtraSelection(selected: ExtraSelection, change: ExtraStep): ExtraSelection {
  const extra = change.findExtra(change.key);
  if (extra && isUpgradeExtra(extra)) {
    return stepUpgradeSelection(selected, change, extra);
  }
  const next = Math.max(0, (selected[change.key] ?? 0) + change.delta);
  const cap = capFor(change.key, change.findExtra, change.persons);
  return { ...selected, [change.key]: change.delta > 0 ? Math.min(next, cap) : next };
}

/** An upgrade that is on follows the persons with a bed; another extra is only lowered. */
function syncedQuantity(quantity: number, extra: SelectableExtra | null, persons: ExtraPersons) {
  if (!extra) {
    return quantity;
  }
  if (isUpgradeExtra(extra)) {
    return quantity > 0 ? persons.withBed : 0;
  }
  return Math.min(quantity, extraMaximum(extra, persons));
}

/**
 * Card #811: re-derives the selection after the travellers changed, up and down: a selected
 * upgrade becomes the persons with a bed (off when none is left), any other extra is lowered to
 * its maximum. The same object when nothing changes.
 */
export function syncExtraSelection(
  selected: ExtraSelection,
  findExtra: ExtraLookup,
  persons: ExtraPersons,
): ExtraSelection {
  const synced = Object.entries(selected).map(
    ([key, quantity]) =>
      [key, syncedQuantity(quantity, findExtra(key), persons)] as [string, number],
  );
  const changed = synced.some(([key, quantity]) => quantity !== selected[key]);
  return changed ? Object.fromEntries(synced) : selected;
}
