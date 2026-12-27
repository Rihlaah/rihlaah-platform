import type { Translate } from '@/lib/i18n/translate';

// Card #764: the DETAIL of the database error DUPLICATE_PASSPORT says whose number is used already:
// the place of the traveller in what was sent, 0 for the main applicant. It never says who else
// holds the number. Two saves at the same moment give the error without a DETAIL.

export interface HajjDuplicatePassport {
  sortOrder: number;
  /** As it was entered. */
  number: string;
  /** The earlier traveller of the same form with this number. */
  sameAs: number | null;
}

export function readDuplicatePassport(
  details: string | null | undefined,
): HajjDuplicatePassport | null {
  try {
    const detail = JSON.parse(details ?? '') as Record<string, unknown> | null;
    const { sort_order: sortOrder, passport_number: number, same_as_sort_order } = detail ?? {};
    if (typeof sortOrder !== 'number' || typeof number !== 'string') {
      return null;
    }
    return {
      sortOrder,
      number,
      sameAs: typeof same_as_sort_order === 'number' ? same_as_sort_order : null,
    };
  } catch {
    return null;
  }
}

/** The field with the number, in a body that holds the main applicant under `mainKey`. */
export function passportFieldOf(sortOrder: number, mainKey: string): string {
  const person = sortOrder === 0 ? mainKey : `companions.${sortOrder - 1}`;
  return `${person}.passport_number`;
}

/** The sentence above the form and the one at the field. `translate` reads `hajj.public`. */
export function duplicatePassportTexts(
  passport: HajjDuplicatePassport,
  nameOf: (sortOrder: number) => string,
  translate: Translate,
): { message: string; fieldMessage: string } {
  const values = { number: passport.number, name: nameOf(passport.sortOrder) };
  if (passport.sameAs === null) {
    return {
      message: translate('package.api.duplicatePassportOf', values),
      fieldMessage: translate('validation.passportUsed'),
    };
  }
  const other = nameOf(passport.sameAs);
  return {
    message: translate('package.api.duplicatePassportTwice', { ...values, other }),
    fieldMessage: translate('validation.passportTwice', { name: other }),
  };
}
