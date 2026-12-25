import { packageFieldMessages, packageSaveSchema } from '../package-body';
import { mainAddressesOf, travellerEmailProblems } from './package-email';
import { atFormFields, isBlankTraveller, type PackageForm, packageSaveBody } from './package-form';

import type { HajjPackageOpenView } from '../package-types';
import type { PackageCopy } from './package-missing';

const SCHEMA_PREFIX = 'package.';

export interface PackageCheck {
  view: HajjPackageOpenView;
  form: PackageForm;
  token: string;
  /** Reads `hajj.public.package`. */
  copy: PackageCopy;
  /** False: keep for later, where blank travellers are fine. */
  submit?: boolean;
}

/**
 * Why "save" would be refused, by field: the errors of the route's schema, and of the address rule
 * that only this form has.
 */
export function packageFormErrors({ view, form, token, copy, submit = true }: PackageCheck) {
  const schema = packageSaveSchema((key) => copy(key.slice(SCHEMA_PREFIX.length)));
  const checked = schema.safeParse(packageSaveBody(form, token, submit));
  const errors = checked.success
    ? {}
    : atFormFields(packageFieldMessages(checked.error), form, submit);
  const problems = travellerEmailProblems(form, mainAddressesOf(view));
  for (const [path, problem] of Object.entries(problems)) {
    if (submit || !isBlankTraveller(form.companions[Number(path.split('.')[1])]!)) {
      errors[path] ??= copy(`validation.${problem}`);
    }
  }
  return errors;
}
