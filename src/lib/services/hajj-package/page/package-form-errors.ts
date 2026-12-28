import { packageFieldMessages, packageSaveSchema } from '../package-body';
import { mainAddressesOf, travellerEmailProblems } from './package-email';
import { type PackageForm, packageSaveBody } from './package-form';
import { travellerPassportProblems } from './package-passport';

import type { HajjPackageOpenView } from '../package-types';
import type { PackageCopy } from './package-missing';

const SCHEMA_PREFIX = 'package.';

export interface PackageCheck {
  view: HajjPackageOpenView;
  form: PackageForm;
  token: string;
  /** Reads `hajj.public.package`. */
  copy: PackageCopy;
  /** False: keep for later, where travellers may be incomplete. */
  submit?: boolean;
}

/**
 * Why "save" would be refused, by field: the errors of the route's schema, and of the address and
 * passport rules between the travellers.
 */
export function packageFormErrors({ view, form, token, copy, submit = true }: PackageCheck) {
  const schema = packageSaveSchema((key) => copy(key.slice(SCHEMA_PREFIX.length)));
  const checked = schema.safeParse(packageSaveBody(form, token, submit));
  const errors = checked.success ? {} : packageFieldMessages(checked.error);
  const problems = travellerEmailProblems(form, mainAddressesOf(view));
  for (const [path, problem] of Object.entries(problems)) {
    if (submit || problem !== 'emailRequired') {
      errors[path] ??= copy(`validation.${problem}`);
    }
  }
  for (const [path, name] of Object.entries(travellerPassportProblems(view, form, copy))) {
    errors[path] ??= copy('validation.passportTwice', { name });
  }
  return errors;
}
