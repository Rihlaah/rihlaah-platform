import { readDuplicatePassport } from '@/lib/services/hajj/duplicate-passport';

import { HajjRegistrationActionError } from './action-error';

import type { HajjRefusalCode } from './refusals';

// Card #764: a refused passport number says which traveller it is about. Who else holds the number
// is never told.

interface Refusal {
  code: HajjRefusalCode;
  details: string | null;
}

/**
 * `names` holds the travellers in the order of the registration, the main applicant first. With one
 * traveller the field is known without a DETAIL.
 */
export function refusalWithPassport(
  { code, details }: Refusal,
  names: readonly string[],
  fieldOf?: (sortOrder: number) => string,
): HajjRegistrationActionError {
  const passport = code === 'DUPLICATE_PASSPORT' ? readDuplicatePassport(details) : null;
  if (!passport) {
    const isOnlyOne = code === 'DUPLICATE_PASSPORT' && names.length === 1;
    return new HajjRegistrationActionError(code, isOnlyOne && fieldOf ? [fieldOf(0)] : undefined);
  }
  const { number, sortOrder, sameAs } = passport;
  return new HajjRegistrationActionError(code, fieldOf && [fieldOf(sortOrder)], {
    number,
    name: names[sortOrder] ?? '',
    other: sameAs === null ? null : (names[sameAs] ?? ''),
  });
}
