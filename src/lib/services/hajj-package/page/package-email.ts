import type { HajjPackageOpenView } from '../package-types';
import type { PackageForm } from './package-form';

// Card #772: every traveller has an e-mail address of their own, and so their own sign-in in the
// app, or is linked to the main applicant's account. A rule of this form only: the public and site
// routes accept a traveller without an address. Client safe.

export type EmailProblem = 'emailRequired' | 'emailTaken';

const normalised = (email: string | null | undefined) => (email ?? '').trim().toLowerCase();

/** The addresses the main applicant signs in or is written to with. */
export function mainAddressesOf({
  registration,
  persons,
}: Pick<HajjPackageOpenView, 'registration' | 'persons'>) {
  return [registration.contact.email, persons.find((person) => person.is_main_applicant)?.email];
}

/**
 * What is wrong with the travellers' addresses, by field path. An adult needs one unless linked;
 * none may be the main applicant's or that of a traveller above.
 */
export function travellerEmailProblems(
  form: PackageForm,
  mainAddresses: (string | null | undefined)[],
): Record<string, EmailProblem> {
  const used = new Set(mainAddresses.map(normalised).filter(Boolean));
  const problems: Record<string, EmailProblem> = {};
  form.companions.forEach((traveller, index) => {
    const path = `companions.${index}.email`;
    const email = normalised(traveller.email);
    if (used.has(email)) {
      problems[path] = 'emailTaken';
    } else if (email) {
      used.add(email);
    } else if (traveller.person_type === 'adult' && !traveller.no_email) {
      problems[path] = 'emailRequired';
    }
  });
  return problems;
}
