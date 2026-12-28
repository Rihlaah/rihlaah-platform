import { personTypeByName } from '@/lib/services/booking/pricing';

import type { PersonTypeConfig } from '@/lib/types/person-type';

/** Matches the config `name` first, then the singular label ("Volwassene"). */
export function findPersonType(
  personTypes: PersonTypeConfig[],
  label: string,
): PersonTypeConfig | undefined {
  const target = label.trim().toLowerCase();
  if (!target) {
    return undefined;
  }
  return (
    personTypeByName(personTypes, label) ??
    personTypes.find((type) => (type.label_singular ?? '').trim().toLowerCase() === target)
  );
}

export function personDisplayName(first: string | null, last: string | null): string {
  return [first, last]
    .filter((part) => part && part.trim())
    .join(' ')
    .trim();
}
