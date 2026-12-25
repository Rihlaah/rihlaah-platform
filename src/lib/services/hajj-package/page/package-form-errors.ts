import { packageFieldMessages, packageSaveSchema } from '../package-body';
import { mainAddressesOf, travellerEmailProblems } from './package-email';
import { type PackageForm, packageSaveBody } from './package-form';

import type { HajjPackageOpenView } from '../package-types';
import type { PackageCopy } from './package-missing';

const SCHEMA_PREFIX = 'package.';

export interface PackageCheck {
  view: HajjPackageOpenView;
  form: PackageForm;
  token: string;
  /** Reads `hajj.public.package`. */
  copy: PackageCopy;
}

/**
 * Why "save" would be refused, by field: the errors of the route's schema, and of the address rule
 * that only this form has.
 */
export function packageFormErrors({ view, form, token, copy }: PackageCheck) {
  const schema = packageSaveSchema((key) => copy(key.slice(SCHEMA_PREFIX.length)));
  const checked = schema.safeParse(packageSaveBody(form, token));
  const errors = checked.success ? {} : packageFieldMessages(checked.error);
  const problems = travellerEmailProblems(form, mainAddressesOf(view));
  for (const [path, problem] of Object.entries(problems)) {
    errors[path] ??= copy(`validation.${problem}`);
  }
  return errors;
}
