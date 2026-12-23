import { type ExtraLimitFields, maxExtraQuantity } from '@/lib/booking-settings/booking-categories';

/**
 * Card #795: the maximum per person on the booking pages. A booking holds at
 * most max x number of persons of an extra; every checkout template uses these.
 */

export type ExtraSelection = Record<string, number>;

/** The extra behind a selection key, or null when the page does not know it. */
export type ExtraLookup = (key: string) => ExtraLimitFields | null;

export function countAllPersons(travelers: Record<string, number>): number {
  return Object.values(travelers).reduce((total, count) => total + count, 0);
}

export function canAddExtra(
  extra: ExtraLimitFields,
  quantity: number,
  personCount: number,
): boolean {
  return quantity < maxExtraQuantity(extra, personCount);
}

function capFor(key: string, findExtra: ExtraLookup, personCount: number): number {
  const extra = findExtra(key);
  return extra ? maxExtraQuantity(extra, personCount) : Number.POSITIVE_INFINITY;
}

export function stepExtraSelection(
  selected: ExtraSelection,
  change: { key: string; delta: number; findExtra: ExtraLookup; personCount: number },
): ExtraSelection {
  const next = Math.max(0, (selected[change.key] ?? 0) + change.delta);
  const cap = capFor(change.key, change.findExtra, change.personCount);
  return { ...selected, [change.key]: change.delta > 0 ? Math.min(next, cap) : next };
}

/** Lowers every quantity above its maximum; the same object when nothing changes. */
export function clampExtraSelection(
  selected: ExtraSelection,
  findExtra: ExtraLookup,
  personCount: number,
): ExtraSelection {
  const clamped = Object.entries(selected).map(
    ([key, quantity]) =>
      [key, Math.min(quantity, capFor(key, findExtra, personCount))] as [string, number],
  );
  const changed = clamped.some(([key, quantity]) => quantity !== selected[key]);
  return changed ? Object.fromEntries(clamped) : selected;
}
