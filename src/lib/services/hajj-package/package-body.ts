import {
  createHajjPackageReportSchema,
  createHajjPackageSaveSchema,
} from '@/lib/validations/hajj-package-save.schema';

import type { Translate } from '@/lib/i18n/translate';
import type { ZodError } from 'zod';

// Card #768: the save schema with the messages of the caller's language, and its errors by field.

/** `translate` reads `hajj.public`. */
export function packageSaveSchema(translate: Translate) {
  return createHajjPackageSaveSchema((key) => translate(`package.validation.${key}`));
}

/** Card #830: the body of step 1. `translate` reads `hajj.public`. */
export function packageReportSchema(translate: Translate) {
  return createHajjPackageReportSchema((key) => translate(`package.validation.${key}`));
}

/** The first message of every wrong field, by its path in the body. */
export function packageFieldMessages(error: ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    fields[issue.path.map(String).join('.')] ??= issue.message;
  }
  return fields;
}

/** The fields of a multipart body, or null when the body is no form. */
export async function readFormFields(req: Request): Promise<unknown> {
  try {
    return Object.fromEntries(await req.formData());
  } catch {
    return null;
  }
}
