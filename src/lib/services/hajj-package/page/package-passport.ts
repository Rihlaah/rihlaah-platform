import { personName } from './package-missing';

import type { HajjPackageOpenView } from '../package-types';
import type { PackageForm } from './package-form';
import type { PackageCopy } from './package-missing';

const compared = (number: string | null | undefined) =>
  (number ?? '').replace(/\s/g, '').toUpperCase();

/**
 * Card #764: the same passport number twice in the form is an error at the second traveller; the
 * value is the name of the first one. Client safe.
 */
export function travellerPassportProblems(
  view: HajjPackageOpenView,
  form: PackageForm,
  copy: PackageCopy,
): Record<string, string> {
  const main = view.persons.find((person) => person.is_main_applicant);
  const holders = new Map<string, string>();
  if (main) {
    const number = compared(form.main_applicant.passport_number);
    holders.set(number, personName(main, copy('summary.you')));
  }
  const problems: Record<string, string> = {};
  form.companions.forEach((traveller, index) => {
    const number = compared(traveller.passport_number);
    const holder = holders.get(number);
    if (!number) {
      return;
    }
    if (holder === undefined) {
      const name = personName(traveller, copy('travellers.name', { number: index + 1 }));
      holders.set(number, name);
    } else {
      problems[`companions.${index}.passport_number`] = holder;
    }
  });
  return problems;
}
