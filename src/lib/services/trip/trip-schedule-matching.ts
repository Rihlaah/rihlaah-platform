/**
 * Card #805: which existing generated item each newly generated item replaces. A check-in or
 * check-out item is found on its stay first; older items have no stay yet and are found on
 * date and name. An existing item is taken only once.
 */

import type { ActivityData } from './trip-schedule-service';

const TIME_FORMAT_LENGTH = 5;

const STAY_ITEM_PREFIXES = ['Inchecken hotel ', 'Uitchecken hotel '];

type MatchRule = (generated: ActivityData, existing: ActivityData) => boolean;

export interface ActivityPair {
  activity: ActivityData;
  existing?: ActivityData;
}

function sameStayKind(first: string, second: string): boolean {
  return STAY_ITEM_PREFIXES.some((prefix) => first.startsWith(prefix) && second.startsWith(prefix));
}

/** An item linked to a stay never serves another stay. */
function fitsStay(generated: ActivityData, existing: ActivityData): boolean {
  const stay = generated.stay_accommodation_id;
  return !stay || !existing.stay_accommodation_id || existing.stay_accommodation_id === stay;
}

function sameDateAndName(generated: ActivityData, existing: ActivityData): boolean {
  return (
    fitsStay(generated, existing) &&
    generated.date === existing.date &&
    generated.name.trim() === (existing.name ?? '').trim()
  );
}

function minutesOf(time: string): string {
  return (time ?? '').substring(0, TIME_FORMAT_LENGTH);
}

// From the surest rule to the weakest.
const MATCH_RULES: MatchRule[] = [
  (generated, existing) =>
    Boolean(generated.stay_accommodation_id) &&
    generated.stay_accommodation_id === existing.stay_accommodation_id &&
    sameStayKind(generated.name, existing.name),
  (generated, existing) =>
    sameDateAndName(generated, existing) && minutesOf(generated.time) === minutesOf(existing.time),
  sameDateAndName,
];

/** Of several candidates the one with a remark, so no remark gets lost. */
function preferred(candidates: ActivityData[]): ActivityData | undefined {
  return candidates.find((candidate) => candidate.remarks) ?? candidates[0];
}

export function pairWithExisting(
  generated: ActivityData[],
  existing: ActivityData[],
): ActivityPair[] {
  const pairs: ActivityPair[] = generated.map((activity) => ({ activity }));
  const free = new Set(existing);
  for (const matches of MATCH_RULES) {
    for (const pair of pairs.filter((candidate) => !candidate.existing)) {
      pair.existing = preferred([...free].filter((item) => matches(pair.activity, item)));
      if (pair.existing) {
        free.delete(pair.existing);
      }
    }
  }
  return pairs;
}
